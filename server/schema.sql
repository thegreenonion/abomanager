CREATE TABLE IF NOT EXISTS contracts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, provider text NOT NULL,
 price_cents integer NOT NULL,
 billing_interval text NOT NULL CHECK(billing_interval IN ('monthly','quarterly','yearly')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','cancelled','archived')),
 category text NOT NULL DEFAULT 'Sonstiges'
);
CREATE TABLE IF NOT EXISTS contract_terms (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL UNIQUE REFERENCES contracts(id) ON DELETE CASCADE,
 start_date date NOT NULL, end_date date NOT NULL, notice_period integer NOT NULL,
 notice_unit text NOT NULL CHECK(notice_unit IN ('days','weeks','months')),
 renewal_rule text NOT NULL CHECK(renewal_rule IN ('none','monthly','yearly'))
);
CREATE TABLE IF NOT EXISTS reminders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
 remind_at timestamptz NOT NULL, sent_at timestamptz,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed'))
);
CREATE TABLE IF NOT EXISTS payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
 amount_cents integer NOT NULL CHECK(amount_cents>=0), paid_at timestamptz NOT NULL
);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS billing_day integer CHECK(billing_day BETWEEN 1 AND 31);
-- Protect already processed days from retroactive charges after contract edits.
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS payments_synced_through date;
-- Preserve the original first term end when a cancellation fixes a later end.
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS cancellation_effective_date date;
ALTER TABLE contract_terms ADD COLUMN IF NOT EXISTS initial_end_date date;
-- Retain the calendar anchor before advancing the mutable current end.
UPDATE contract_terms SET initial_end_date=end_date WHERE initial_end_date IS NULL;
UPDATE contract_terms t SET end_date=c.cancellation_effective_date
 FROM contracts c WHERE c.id=t.contract_id AND c.status IN ('cancelled','archived')
 AND c.cancellation_effective_date IS NOT NULL AND t.end_date<>c.cancellation_effective_date;
ALTER TABLE contract_terms ADD COLUMN IF NOT EXISTS notice_rule text NOT NULL DEFAULT 'relative' CHECK(notice_rule IN ('relative','month_day'));
ALTER TABLE contract_terms ADD COLUMN IF NOT EXISTS notice_day integer CHECK(notice_day BETWEEN 1 AND 31);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS period_start_date date;
-- Preserve legacy dates and amounts before removing redundant fields.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payments' AND column_name='due_date') THEN
  UPDATE payments SET period_start_date=COALESCE(period_start_date,due_date),paid_at=COALESCE(paid_at,due_date::timestamp AT TIME ZONE 'Europe/Berlin');
 END IF;
 UPDATE payments SET period_start_date=(paid_at AT TIME ZONE 'Europe/Berlin')::date WHERE period_start_date IS NULL;
 IF EXISTS(SELECT 1 FROM payments WHERE paid_at IS NULL OR period_start_date IS NULL) THEN
  RAISE EXCEPTION 'Zahlungsdatum oder Abrechnungszeitraum fehlt. Migration wurde abgebrochen.';
 END IF;
END $$;
DROP INDEX IF EXISTS payments_full_period_idx;
ALTER TABLE payments DROP COLUMN IF EXISTS due_date;
ALTER TABLE payments DROP COLUMN IF EXISTS booking_kind;
ALTER TABLE payments DROP COLUMN IF EXISTS is_example;
ALTER TABLE payments ALTER COLUMN paid_at SET NOT NULL;
ALTER TABLE payments ALTER COLUMN period_start_date SET NOT NULL;
CREATE INDEX IF NOT EXISTS payments_period_idx ON payments(contract_id,period_start_date);
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_require_period;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS reminder_days integer[] NOT NULL DEFAULT ARRAY[30,14,7];
ALTER TABLE reminders ADD COLUMN IF NOT EXISTS deadline_date date;
ALTER TABLE reminders ADD COLUMN IF NOT EXISTS offset_days integer;
CREATE UNIQUE INDEX IF NOT EXISTS reminders_schedule_idx ON reminders(contract_id,deadline_date,offset_days);

-- Constraints mirror the shared input schema. Invalid legacy rows abort the
-- transaction instead of silently changing or deleting user data.
DO $$
DECLARE rule record;
BEGIN
 FOR rule IN SELECT * FROM (VALUES
  ('contracts','contracts_valid_price','price_cents BETWEEN 1 AND 100000000'),
  ('contracts','contracts_valid_name','char_length(btrim(name)) BETWEEN 1 AND 100'),
  ('contracts','contracts_valid_provider','char_length(btrim(provider)) BETWEEN 1 AND 100'),
  ('contracts','contracts_valid_category','char_length(btrim(category)) BETWEEN 1 AND 80'),
  ('contracts','contracts_valid_reminder_days','cardinality(reminder_days)<=10 AND array_position(reminder_days,NULL) IS NULL AND 1<=ALL(reminder_days) AND 365>=ALL(reminder_days)'),
  ('contract_terms','terms_valid_notice','notice_period BETWEEN 1 AND 365'),
  ('contract_terms','terms_valid_dates','start_date BETWEEN DATE ''1900-01-01'' AND DATE ''2200-12-31'' AND end_date BETWEEN DATE ''1900-01-01'' AND DATE ''2200-12-31'' AND end_date>start_date'),
  ('contract_terms','terms_fixed_notice_required','notice_rule<>''month_day'' OR notice_day IS NOT NULL')
 ) AS rules(table_name,constraint_name,expression)
 LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=rule.table_name::regclass AND conname=rule.constraint_name) THEN
   EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%s) NOT VALID',rule.table_name,rule.constraint_name,rule.expression);
  END IF;
  EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I',rule.table_name,rule.constraint_name);
 END LOOP;
END $$;
ALTER TABLE contracts DROP CONSTRAINT IF EXISTS contracts_positive_price;
ALTER TABLE contracts DROP CONSTRAINT IF EXISTS contracts_price_cents_check;
ALTER TABLE contract_terms DROP CONSTRAINT IF EXISTS terms_positive_notice;
ALTER TABLE contract_terms DROP CONSTRAINT IF EXISTS contract_terms_notice_period_check;
ALTER TABLE contract_terms DROP CONSTRAINT IF EXISTS contract_terms_check;
-- Each retained composite B-tree covers lookups by contract_id as its first key.
CREATE INDEX IF NOT EXISTS payments_history_idx ON payments(contract_id,paid_at DESC,id);
DROP INDEX IF EXISTS payments_contract_idx;
DROP INDEX IF EXISTS reminders_contract_idx;
-- No live external references may be discarded by this simplification.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payments' AND column_name='external_reference') THEN
  IF EXISTS(SELECT 1 FROM payments WHERE external_reference IS NOT NULL) THEN
   RAISE EXCEPTION 'Externe Zahlungsreferenzen vorhanden. Migration abgebrochen, damit keine Daten verloren gehen.';
  END IF;
 END IF;
END $$;
DROP INDEX IF EXISTS payments_reference_idx;
ALTER TABLE payments DROP COLUMN IF EXISTS external_reference;

-- Existing contracts remain assigned to a disabled account until its password is set locally.
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 username text NOT NULL UNIQUE CHECK (length(username) BETWEEN 1 AND 100 AND username=btrim(username)),
 password_hash text NOT NULL
);
INSERT INTO users(id,username,password_hash) VALUES('00000000-0000-4000-8000-000000000001','bestand','disabled') ON CONFLICT(id) DO NOTHING;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id);
UPDATE contracts SET user_id='00000000-0000-4000-8000-000000000001' WHERE user_id IS NULL;
ALTER TABLE contracts ALTER COLUMN user_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS contracts_user_idx ON contracts(user_id);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);

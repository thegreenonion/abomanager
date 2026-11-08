CREATE TABLE IF NOT EXISTS contracts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, provider text NOT NULL,
 price_cents integer NOT NULL CHECK(price_cents>=0),
 billing_interval text NOT NULL CHECK(billing_interval IN ('monthly','quarterly','yearly')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','cancelled','archived')),
 category text NOT NULL DEFAULT 'Sonstiges'
);
CREATE TABLE IF NOT EXISTS contract_terms (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL UNIQUE REFERENCES contracts(id) ON DELETE CASCADE,
 start_date date NOT NULL, end_date date NOT NULL, notice_period integer NOT NULL CHECK(notice_period>=0),
 notice_unit text NOT NULL CHECK(notice_unit IN ('days','weeks','months')),
 renewal_rule text NOT NULL CHECK(renewal_rule IN ('none','monthly','yearly')),
 CHECK(end_date>=start_date)
);
CREATE TABLE IF NOT EXISTS reminders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
 remind_at timestamptz NOT NULL, sent_at timestamptz,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed'))
);
CREATE TABLE IF NOT EXISTS payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
 amount_cents integer NOT NULL CHECK(amount_cents>=0), due_date date NOT NULL, paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS reminders_contract_idx ON reminders(contract_id);
CREATE INDEX IF NOT EXISTS payments_contract_idx ON payments(contract_id);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS is_example boolean NOT NULL DEFAULT false;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS billing_day integer CHECK(billing_day BETWEEN 1 AND 31);
ALTER TABLE contract_terms ADD COLUMN IF NOT EXISTS notice_rule text NOT NULL DEFAULT 'relative' CHECK(notice_rule IN ('relative','month_day'));
ALTER TABLE contract_terms ADD COLUMN IF NOT EXISTS notice_day integer CHECK(notice_day BETWEEN 1 AND 31);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS period_start_date date;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS booking_kind text NOT NULL DEFAULT 'full' CHECK(booking_kind IN ('full','partial'));
ALTER TABLE payments ADD COLUMN IF NOT EXISTS external_reference text;
CREATE UNIQUE INDEX IF NOT EXISTS payments_reference_idx ON payments(contract_id,external_reference) WHERE external_reference IS NOT NULL;
-- One complete charge per explicitly identified billing period. Partial entries
-- remain possible. Legacy rows are preserved and reported if ambiguous.
CREATE UNIQUE INDEX IF NOT EXISTS payments_full_period_idx ON payments(contract_id,period_start_date) WHERE period_start_date IS NOT NULL AND booking_kind='full';
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='payments'::regclass AND conname='payments_require_period') THEN
  ALTER TABLE payments ADD CONSTRAINT payments_require_period CHECK(period_start_date IS NOT NULL) NOT VALID;
 END IF;
END $$;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS reminder_days integer[] NOT NULL DEFAULT ARRAY[30,14,7];
ALTER TABLE reminders ADD COLUMN IF NOT EXISTS deadline_date date;
ALTER TABLE reminders ADD COLUMN IF NOT EXISTS offset_days integer;
CREATE UNIQUE INDEX IF NOT EXISTS reminders_schedule_idx ON reminders(contract_id,deadline_date,offset_days);

-- Enforce positive values on new writes without rewriting legacy records.
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='contracts'::regclass AND conname='contracts_positive_price') THEN
  ALTER TABLE contracts ADD CONSTRAINT contracts_positive_price CHECK(price_cents>0) NOT VALID;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='contract_terms'::regclass AND conname='terms_positive_notice') THEN
  ALTER TABLE contract_terms ADD CONSTRAINT terms_positive_notice CHECK(notice_period>0) NOT VALID;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM contracts WHERE price_cents<=0) THEN
  ALTER TABLE contracts VALIDATE CONSTRAINT contracts_positive_price;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM contract_terms WHERE notice_period<=0) THEN
  ALTER TABLE contract_terms VALIDATE CONSTRAINT terms_positive_notice;
 END IF;
END $$;

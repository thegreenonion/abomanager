import type {PoolClient} from 'pg';
import {bookingPeriod,type PaymentContract} from './payment-overview.ts';
// Freeze historical period identities before future contract edits can change the
// schedule. Ambiguous legacy full charges are preserved and shown as warnings.
export async function migratePaymentPeriods(client:PoolClient){
 const contracts=await client.query('SELECT c.*,t.start_date,t.end_date,t.notice_period,t.notice_unit,t.renewal_rule FROM contracts c JOIN contract_terms t ON t.contract_id=c.id');
 const bookings=await client.query('SELECT * FROM payments ORDER BY id');
 for(const c of contracts.rows as PaymentContract[]){
  const own=bookings.rows.filter(b=>b.contract_id===c.id);
  for(const b of own.filter(b=>!b.period_start_date)){
   const period=bookingPeriod(c,b);
   const full=own.filter(other=>(other.booking_kind??'full')==='full'&&bookingPeriod(c,other)===period);
   if(b.booking_kind==='full'&&full.length>1)continue;
   await client.query('UPDATE payments SET period_start_date=$1 WHERE id=$2 AND period_start_date IS NULL',[period,b.id]);
  }
 }
}

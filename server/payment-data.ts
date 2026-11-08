import type {PoolClient} from 'pg';
import {pool} from './db.ts';
import {paymentOverview} from './payment-overview.ts';
export async function loadPaymentOverview(today:string,existingClient?:PoolClient){
 const client=existingClient??await pool.connect();
 try{
  if(!existingClient)await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const contracts=await client.query('SELECT c.*,t.start_date,t.end_date,t.notice_period,t.notice_unit,t.renewal_rule,t.notice_rule,t.notice_day FROM contracts c JOIN contract_terms t ON t.contract_id=c.id');
  // All dates and statuses are needed: an early payment can settle a future period,
  // and cancelled contracts can still have outstanding obligations.
  const bookings=await client.query('SELECT p.*,CASE WHEN p.paid_at<=now() THEN p.paid_at ELSE NULL END AS paid_at FROM payments p ORDER BY p.id');
  const result=paymentOverview(contracts.rows,bookings.rows,today);
  if(!existingClient)await client.query('COMMIT');
  return result;
 }catch(error){if(!existingClient)await client.query('ROLLBACK');throw error;}finally{if(!existingClient)client.release();}
}

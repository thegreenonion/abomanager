import type {PoolClient} from 'pg';
import {pool} from './db.ts';
import {paymentOverview} from './payment-overview.ts';
export async function loadPaymentOverview(today:string,existingClient:PoolClient|undefined,userId:string){
 const client=existingClient??await pool.connect();
 try{
  if(!existingClient)await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const contracts=await client.query('SELECT c.*,t.start_date,t.end_date,t.initial_end_date,t.notice_period,t.notice_unit,t.renewal_rule,t.notice_rule,t.notice_day FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.user_id=$1',[userId]);
  // All dates and statuses are needed: an early payment can settle a future period,
  // and cancelled contracts can still have outstanding obligations.
  const bookings=await client.query('SELECT p.* FROM payments p JOIN contracts c ON c.id=p.contract_id WHERE c.user_id=$1 ORDER BY p.id',[userId]);
  const result=paymentOverview(contracts.rows.map(c=>({...c,end_date:c.cancellation_effective_date??c.end_date})),bookings.rows,today);
  if(!existingClient)await client.query('COMMIT');
  return result;
 }catch(error){if(!existingClient)await client.query('ROLLBACK');throw error;}finally{if(!existingClient)client.release();}
}

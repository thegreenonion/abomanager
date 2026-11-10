import type {PoolClient} from 'pg';
import {intervalMonths,paymentAt,todayBerlin} from './dates.ts';
import {type Booking,type PaymentContract} from './payment-overview.ts';
import {pool} from './db.ts';
import {syncContractEnds} from './contract-lifecycle.ts';

// The same anchored calendar schedule drives forecasts and persisted payments.
export function duePayments(contracts:(PaymentContract&{payments_synced_through?:string|null})[],bookings:Booking[],today:string){
 const result:{contract_id:string;day:string;amount_cents:number}[]=[];
 const booked=new Map<string,Set<string>>();
 for(const b of bookings){const periods=booked.get(b.contract_id)??new Set<string>();periods.add(b.period_start_date);booked.set(b.contract_id,periods);}
 for(const c of contracts){
  if(c.status==='archived'||(c.payments_synced_through&&c.payments_synced_through>=today))continue;
  const through=c.payments_synced_through;
  const elapsed=through?(Number(through.slice(0,4))-Number(c.start_date.slice(0,4)))*12+Number(through.slice(5,7))-Number(c.start_date.slice(5,7)):0;
  let firstIndex=Math.max(0,Math.floor(elapsed/intervalMonths(c.billing_interval)));
  while(through&&paymentAt(c.start_date,c.billing_interval,firstIndex,c.billing_day)<=through)firstIndex++;
  for(let index=firstIndex;;index++){
   const day=paymentAt(c.start_date,c.billing_interval,index,c.billing_day);
   if(day>today||((c.status==='cancelled'||c.renewal_rule==='none')&&day>=c.end_date))break;
   if(index>12000)throw new Error('Zu viele vergangene Zahlungsperioden. Bitte Vertragsbeginn prüfen.');
   if(booked.get(c.id)?.has(day))continue;
   const amount=c.price_cents;
   if(amount)result.push({contract_id:c.id,day,amount_cents:amount});
  }
 }
 return result;
}
export async function syncDuePayments(client:PoolClient,today=todayBerlin()){
 const pending="c.status<>'archived' AND t.start_date<=$1 AND (c.payments_synced_through IS NULL OR c.payments_synced_through<$1) AND ((c.status='active' AND t.renewal_rule<>'none') OR c.payments_synced_through IS NULL OR COALESCE(c.cancellation_effective_date,t.end_date)>c.payments_synced_through)";
 // Normal requests after the daily reconciliation do not lock any rows or load
 // payment history. Recheck after taking the lock to serialize competing workers.
 const check=await client.query(`SELECT EXISTS(SELECT 1 FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE ${pending}) AS pending`,[today]);
 if(!check.rows[0].pending)return {contracts:0,payments:0};
 // Shared across requests/processes; held until the surrounding transaction ends.
 await client.query('SELECT pg_advisory_xact_lock(907532)');
 const contracts=await client.query(`SELECT c.*,t.start_date,t.end_date,t.initial_end_date,t.notice_period,t.notice_unit,t.renewal_rule FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE ${pending} FOR UPDATE OF c,t`,[today]);
 if(!contracts.rowCount)return {contracts:0,payments:0};
 const ids=contracts.rows.map(c=>c.id);
 const bookings=await client.query('SELECT p.* FROM payments p JOIN contracts c ON c.id=p.contract_id WHERE p.contract_id=ANY($1::uuid[]) AND p.period_start_date<=$2 AND (c.payments_synced_through IS NULL OR p.period_start_date>c.payments_synced_through)',[ids,today]);
 const due=duePayments(contracts.rows.map(c=>({...c,end_date:c.cancellation_effective_date??c.end_date})),bookings.rows,today);
 for(const payment of due){
  await client.query("INSERT INTO payments(contract_id,amount_cents,paid_at,period_start_date) VALUES($1,$2,($3::date+time '00:00') AT TIME ZONE 'Europe/Berlin',$3) ON CONFLICT DO NOTHING",[payment.contract_id,payment.amount_cents,payment.day]);
 }
 await client.query('UPDATE contracts SET payments_synced_through=$1 WHERE id=ANY($2::uuid[])',[today,ids]);
 return {contracts:contracts.rowCount,payments:due.length};
}
export async function synchronizePayments(){
 const client=await pool.connect();
 try{await client.query('BEGIN');await syncContractEnds(client,todayBerlin());const result=await syncDuePayments(client);
  // Book any outstanding periods before making an ended cancellation inactive.
  await client.query('SELECT pg_advisory_xact_lock(907532)');
  await client.query("UPDATE contracts c SET status='archived' FROM contract_terms t WHERE t.contract_id=c.id AND c.status='cancelled' AND COALESCE(c.cancellation_effective_date,t.end_date)<=$1",[todayBerlin()]);
  await client.query('COMMIT');return result;}
 catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

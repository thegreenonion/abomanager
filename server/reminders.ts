import type {PoolClient} from 'pg';
import {addDays,addMonths,currentTerm,deadline,type Terms} from './dates.ts';

export function cancellationInfo(terms:Terms,today:string){
 const currentEnd=currentTerm(terms,today);
 let end=currentEnd;
 const step=terms.renewal_rule==='yearly'?12:1;
 const anchor=terms.initial_end_date??terms.end_date;
 let n=0;
 if(terms.renewal_rule!=='none'){
  while(addMonths(anchor,n*step)<currentEnd)n++;
  while(deadline(end,terms)<today){end=addMonths(anchor,++n*step);if(n>12000)throw new Error('Kündigungstermin außerhalb des unterstützten Bereichs.');}
 }
 let previousDeadline:string|null=null;
 if(terms.renewal_rule!=='none'&&end!==anchor){
  const step=terms.renewal_rule==='yearly'?12:1;
  let index=0;
  while(addMonths(anchor,(index+1)*step)<end)index++;
  previousDeadline=deadline(addMonths(anchor,index*step),terms);
 }
 return {current_end_date:currentEnd,cancellation_end_date:end,renewal_committed:end>currentEnd,cancellation_deadline:deadline(end,terms),previous_deadline:previousDeadline};
}

// Reconcile schedules on reads and writes. No delivery is claimed: these are in-app reminders.
export async function syncReminders(client:PoolClient,today:string){
 await client.query('SELECT pg_advisory_xact_lock(907532)');
 const {rows}=await client.query("SELECT c.id,c.reminder_days,t.* FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.status='active'");
 for(const row of rows){
  const id=row.contract_id;
  const applicable=row.renewal_rule!=='none'||row.end_date>today;
  const cutoff=cancellationInfo(row,today).cancellation_deadline;
  const offsets:number[]=applicable?row.reminder_days:[];
  await client.query('DELETE FROM reminders WHERE contract_id=$1 AND sent_at IS NULL AND deadline_date IS NOT NULL AND (deadline_date<>$2 OR NOT (offset_days=ANY($3::int[])))',[id,cutoff,offsets]);
  for(const offset of offsets){
   await client.query("INSERT INTO reminders(contract_id,remind_at,deadline_date,offset_days) VALUES($1,$2::date::timestamp AT TIME ZONE 'Europe/Berlin',$3,$4) ON CONFLICT(contract_id,deadline_date,offset_days) DO NOTHING",[id,addDays(cutoff,-offset),cutoff,offset]);
  }
 }
}

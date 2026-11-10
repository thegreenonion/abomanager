import {addDays,nextPayment} from './dates.ts';
import {cancellationInfo} from './reminders.ts';
import type {Terms} from './dates.ts';
import type {PaymentEvent} from './payment-overview.ts';
type Row=Terms&{status:string;billing_interval:string;reminder_days:number[];id?:string;billing_day?:number|null;cancellation_effective_date?:string|null};
export function contractView<T extends Row>(row:T,today:string,events?:PaymentEvent[]){
 const terms=row.status==='active'?row:{...row,end_date:row.cancellation_effective_date??row.end_date,renewal_rule:'none' as const};
 const info=cancellationInfo(terms,today);
 const calculated=nextPayment(row.start_date,row.billing_interval,today,row.billing_day);
 const next=events?.find(e=>e.contract_id===row.id&&e.kind!=='paid');
 return {...row,...info,reminders:row.reminder_days.map(offset=>({offset_days:offset,remind_on:addDays(info.cancellation_deadline,-offset)})),next_payment:events?(next?.day??null):row.status!=='active'||(row.renewal_rule==='none'&&calculated>=info.current_end_date)?null:calculated,next_payment_amount_cents:next?.amount_cents??null};
}

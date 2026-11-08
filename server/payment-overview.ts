import {addDays,addMonths,intervalMonths,nextPayment,paymentAt} from './dates.ts';
import type {Terms} from './dates.ts';

export type PaymentContract=Terms&{id:string;name:string;provider:string;price_cents:number;billing_interval:string;billing_day?:number|null;status?:string};
export type Booking={id:string;contract_id:string;due_date:string;amount_cents:number;paid_at:string|null;is_example:boolean;period_start_date?:string|null;booking_kind?:'full'|'partial';external_reference?:string|null};
export type PaymentEvent={id:string;contract_id:string;name:string;day:string;period_start_date:string;amount_cents:number;billing_interval:string;kind:'forecast'|'recorded'|'paid';is_example:boolean};
// Explicit periods win. Legacy bookings use the nearest scheduled period.
// Historical dates and amounts are never rewritten.
export function bookingPeriod(c:PaymentContract,b:Booking):string {
 if(b.period_start_date)return b.period_start_date;
 const months=(Number(b.due_date.slice(0,4))-Number(c.start_date.slice(0,4)))*12+Number(b.due_date.slice(5,7))-Number(c.start_date.slice(5,7));
 const index=Math.max(0,Math.floor(months/intervalMonths(c.billing_interval)));
 const candidates=[Math.max(0,index-1),index,index+1].map(i=>paymentAt(c.start_date,c.billing_interval,i,c.billing_day));
 return candidates.sort((a,z)=>Math.abs(Date.parse(a)-Date.parse(b.due_date))-Math.abs(Date.parse(z)-Date.parse(b.due_date)))[0];
}
export function paymentOverview(contracts:PaymentContract[],bookings:Booking[],today:string){
 const first=today.slice(0,7)+'-01',until=addMonths(first,12);
 const events:PaymentEvent[]=[],overdue:PaymentEvent[]=[],future:PaymentEvent[]=[],warnings:string[]=[];
 for(const c of contracts){
  const groups=new Map<string,Booking[]>(),seen=new Set<string>();
  for(const b of bookings.filter(b=>b.contract_id===c.id)){
   const identity=b.external_reference?'ref:'+b.external_reference:'id:'+b.id;
   if(seen.has(identity)){warnings.push(`Doppelte Buchungsreferenz bei ${c.name} wurde nur einmal berücksichtigt.`);continue;}
   seen.add(identity);
   const period=bookingPeriod(c,b),list=groups.get(period)??[];list.push(b);groups.set(period,list);
  }
  const add=(event:PaymentEvent)=>{if(event.kind!=='paid'&&event.day<today)overdue.push(event);else if(event.day>=today){if(event.day<until)events.push(event);if(event.kind!=='paid')future.push(event);}};
  for(const [period,group] of groups){
   const full=group.filter(b=>(b.booking_kind??'full')==='full');
   if(full.length>1)warnings.push(`Mehrere vollständige Buchungen für ${c.name} im Zeitraum ab ${period}: bitte auf Duplikate prüfen. Es wird keine zusätzliche Prognose erzeugt.`);
   for(const b of group)add({id:b.id,contract_id:c.id,name:c.name,day:b.due_date,period_start_date:period,amount_cents:b.amount_cents,billing_interval:c.billing_interval,kind:b.paid_at?'paid':'recorded',is_example:b.is_example});
   if(!full.length){
    const remaining=Math.max(0,c.price_cents-group.reduce((s,b)=>s+b.amount_cents,0));
    if(remaining)add({id:c.id+period+'-remainder',contract_id:c.id,name:c.name,day:period,period_start_date:period,amount_cents:remaining,billing_interval:c.billing_interval,kind:'forecast',is_example:false});
   }
  }
  let due=nextPayment(c.start_date,c.billing_interval,today,c.billing_day);
  let generated=0;
  while(due<until||generated<5){
   if(!canForecast(c,due))break;
   if(!groups.has(due)){add({id:c.id+due,contract_id:c.id,name:c.name,day:due,period_start_date:due,amount_cents:c.price_cents,billing_interval:c.billing_interval,kind:'forecast',is_example:false});generated++;}
   due=nextPayment(c.start_date,c.billing_interval,addDays(due,1),c.billing_day);
  }
 }
 const sort=(a:PaymentEvent,b:PaymentEvent)=>a.day.localeCompare(b.day)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id);
 events.sort(sort);overdue.sort(sort);future.sort(sort);
 const months=Array.from({length:12},(_,i)=>{
  const month=addMonths(first,i),end=addMonths(month,1);
  return {month,amount_cents:events.filter(e=>e.day.slice(0,7)===month.slice(0,7)&&e.kind!=='paid').reduce((s,e)=>s+e.amount_cents,0),monthly_cents:contracts.filter(c=>(!c.status||c.status==='active'||c.status==='cancelled')&&c.start_date<end&&((c.status!=='cancelled'&&c.renewal_rule!=='none')||c.end_date>(month<today?today:month))).reduce((s,c)=>s+c.price_cents/intervalMonths(c.billing_interval),0)};
 });
 const daily_forecast=Array.from({length:21},(_,i)=>{const day=addDays(today,i);return {day,amount_cents:events.filter(e=>e.day===day&&e.kind!=='paid').reduce((s,e)=>s+e.amount_cents,0)};});
 return {today,events,months,daily_forecast,upcoming:future.slice(0,5),next_payments:future.filter((e,i)=>future.findIndex(p=>p.contract_id===e.contract_id)===i),overdue,overdue_cents:overdue.reduce((s,e)=>s+e.amount_cents,0),warnings};
}
function canForecast(c:PaymentContract,day:string){return c.status==='cancelled'?day<c.end_date:(!c.status||c.status==='active')&&(c.renewal_rule!=='none'||day<c.end_date);}

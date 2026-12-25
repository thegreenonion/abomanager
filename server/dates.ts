import {addMonths} from '../shared/calendar.ts';
export {addMonths} from '../shared/calendar.ts';
export function addDays(value:string, days:number):string {
 const date=new Date(value+'T00:00:00Z'); date.setUTCDate(date.getUTCDate()+days); return date.toISOString().slice(0,10);
}
export function todayBerlin():string {return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export type Terms={start_date:string;end_date:string;initial_end_date?:string|null;notice_period:number;notice_unit:'days'|'weeks'|'months';renewal_rule:'none'|'monthly'|'yearly';notice_rule?:'relative'|'month_day';notice_day?:number|null};
export const intervalMonths=(interval:string)=>interval==='yearly'?12:interval==='quarterly'?3:1;
export function dayInMonth(month:string,day:number):string {const first=month.slice(0,7)+'-01';return addDays(first,Math.min(day,Number(addDays(addMonths(first,1),-1).slice(8)))-1);}
export function deadline(end:string,terms:Terms):string {
 if(terms.notice_rule==='month_day'){const last=addDays(end,-1),fixed=dayInMonth(last,terms.notice_day??10);return fixed>last?last:fixed;}
 return terms.notice_unit==='months'?addMonths(end,-terms.notice_period):addDays(end,-terms.notice_period*(terms.notice_unit==='weeks'?7:1));
}
export function currentTerm(terms:Terms,today:string):string {
 if(terms.renewal_rule==='none') return terms.end_date;
 const step=terms.renewal_rule==='yearly'?12:1;
 const anchor=terms.initial_end_date??terms.end_date;
 let n=0, end=terms.end_date;
 // End dates are exclusive; cancellation commitments are calculated separately.
 while(end<=today){n++;end=addMonths(anchor,n*step);if(n>12000)throw new Error('Vertragslaufzeit außerhalb des unterstützten Bereichs.');}
 return end;
}
export function paymentAt(start:string,interval:string,index:number,billingDay?:number|null):string {
 if(index===0)return start;
 const anchored=addMonths(start,index*intervalMonths(interval));
 return billingDay?dayInMonth(anchored,billingDay):anchored;
}
export function nextPayment(start:string,interval:string,today:string,billingDay?:number|null):string {
 let n=0,result=start;
 while(result<today){result=paymentAt(start,interval,++n,billingDay);if(n>12000)throw new Error('Zahlungsdatum außerhalb des unterstützten Bereichs.');}
 return result;
}
export function elapsedDays(terms:Terms,today:string):number {
 const end=terms.renewal_rule==='none'&&terms.end_date<today?terms.end_date:today;
 return Math.max(0,Math.round((Date.parse(end)-Date.parse(terms.start_date))/86400000));
}

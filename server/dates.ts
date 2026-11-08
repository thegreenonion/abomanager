import {addMonths} from '../shared/calendar.ts';
export {addMonths} from '../shared/calendar.ts';
export function addDays(value:string, days:number):string {
 const date=new Date(value+'T00:00:00Z'); date.setUTCDate(date.getUTCDate()+days); return date.toISOString().slice(0,10);
}
export function todayBerlin():string {return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export type Terms={start_date:string;end_date:string;notice_period:number;notice_unit:'days'|'weeks'|'months';renewal_rule:'none'|'monthly'|'yearly'};
export function deadline(end:string, terms:Terms):string {return terms.notice_unit==='months'?addMonths(end,-terms.notice_period):addDays(end,-terms.notice_period*(terms.notice_unit==='weeks'?7:1));}
export function currentTerm(terms:Terms,today:string):string {
 if(terms.renewal_rule==='none') return terms.end_date;
 const step=terms.renewal_rule==='yearly'?12:1;
 let n=0, end=terms.end_date;
 // Once the cancellation deadline has passed, the next renewal is committed.
 while(deadline(end,terms)<today){n++;end=addMonths(terms.end_date,n*step);if(n>12000)throw new Error('Vertragslaufzeit außerhalb des unterstützten Bereichs.');}
 return end;
}
export function nextPayment(start:string,interval:string,today:string):string {
 const step=interval==='yearly'?12:interval==='quarterly'?3:1;
 let n=0,result=start;
 while(result<today){result=addMonths(start,++n*step);if(n>12000)throw new Error('Zahlungsdatum außerhalb des unterstützten Bereichs.');}
 return result;
}

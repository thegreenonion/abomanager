// Calendar arithmetic shared by forms and backend; UTC avoids daylight-saving shifts.
export function addMonths(value:string,months:number):string {
 const [year,month,day]=value.split('-').map(Number);
 const target=new Date(Date.UTC(year,month-1+months,1));
 const last=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
 target.setUTCDate(Math.min(day,last));
 return target.toISOString().slice(0,10);
}
export function firstContractEnd(start:string,interval:string):string {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isFinite(Date.parse(start+'T00:00:00Z')))return '';
 return addMonths(start,interval==='yearly'?12:interval==='quarterly'?3:1);
}
export function renewalAfterBillingChange(interval:string,current:'none'|'monthly'|'yearly'):'none'|'monthly'|'yearly'{return interval==='yearly'?'yearly':current;}

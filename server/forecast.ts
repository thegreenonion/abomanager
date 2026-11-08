import {addDays,addMonths,nextPayment,type Terms} from './dates.ts';
export type PlannedContract=Terms&{price_cents:number;billing_interval:string};
export function dailyPaymentForecast(contracts:PlannedContract[],today:string){
 return Array.from({length:21},(_,index)=>{
  const day=addDays(today,index);
  const amount_cents=contracts.reduce((sum,contract)=>{
   if(contract.start_date>day||(contract.renewal_rule==='none'&&contract.end_date<day))return sum;
   return sum+(nextPayment(contract.start_date,contract.billing_interval,day)===day?contract.price_cents:0);
  },0);
  return {day,amount_cents};
 });
}
export function paymentForecast(contracts:PlannedContract[],today:string){
 const first=today.slice(0,7)+'-01';
 return Array.from({length:12},(_,index)=>{
  const start=addMonths(first,index),end=addDays(addMonths(start,1),-1);
  let amount_cents=0;
  for(const contract of contracts){
   if(contract.start_date>end)continue;
   if(contract.renewal_rule==='none'&&contract.end_date<start)continue;
   let due=nextPayment(contract.start_date,contract.billing_interval,start<today?today:start);
   while(due<=end){
    if(contract.renewal_rule==='none'&&due>contract.end_date)break;
    amount_cents+=contract.price_cents;
    due=nextPayment(contract.start_date,contract.billing_interval,addDays(due,1));
   }
  }
  return {month:start,amount_cents};
 });
}

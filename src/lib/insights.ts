import type {Contract} from '../types/contracts';
import type {PaymentOverview} from '../types/payments';
import {monthly} from './format';
export const currentInsightContracts=(contracts:Contract[],today:string)=>contracts.filter(c=>c.status!=='archived'&&c.start_date<=today&&((c.status==='active'&&c.renewal_rule!=='none')||(c.cancellation_effective_date??c.end_date)>today));
export function insightMetrics(contracts:Contract[],data:PaymentOverview){
 const months=data.months.slice(0,12),included=new Set(months.map(m=>m.month.slice(0,7)));
 const rhythm={monthly:0,quarterly:0,yearly:0};
 for(const e of data.events)if(e.kind!=='paid'&&e.day>=data.today&&included.has(e.day.slice(0,7))&&e.billing_interval in rhythm)rhythm[e.billing_interval as keyof typeof rhythm]+=e.amount_cents;
 const current=currentInsightContracts(contracts,data.today);
 const comparison=current.reduce((sum,c)=>sum+monthly(c),0),total=months.reduce((sum,m)=>sum+m.amount_cents,0);
 const peak=months.reduce<(typeof months)[number]|null>((best,m)=>m.amount_cents>0&&(!best||m.amount_cents>best.amount_cents)?m:best,null);
 return {months,total,peak,comparison,rhythm,current};
}

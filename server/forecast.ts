import type {Terms} from './dates.ts';
import {paymentOverview} from './payment-overview.ts';
export type PlannedContract=Terms&{price_cents:number;billing_interval:string;billing_day?:number|null};
const prepare=(contracts:PlannedContract[])=>contracts.map((c,i)=>({...c,id:String(i),name:String(i),provider:''}));
// Compatibility helpers use the same engine as the API, with no recorded bookings.
export function paymentForecast(contracts:PlannedContract[],today:string){return paymentOverview(prepare(contracts),[],today).months.map(({month,amount_cents})=>({month,amount_cents}));}
export function dailyPaymentForecast(contracts:PlannedContract[],today:string){return paymentOverview(prepare(contracts),[],today).daily_forecast;}

import type {Contract} from './contracts';
export type Payment={id:string;amount_cents:number;due_date:string;paid_at:string;paid_date:string;is_example:boolean};
export type ContractDetail={today:string;contract:Contract&{status:string};payments:Payment[];history:{month:string;amount_cents:number}[];statistics:{paid_total_cents:number;paid_count:number;average_payment_cents:number|null;annual_cost_cents:number;monthly_cost_cents:number;annual_share_percent:number|null;annual_rank:number|null;active_days:number;open_due_cents:number;open_due_count:number}};

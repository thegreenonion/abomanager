export type ArchivedContract={
 id:string;name:string;provider:string;category:string;price_cents:number;
 billing_interval:'monthly'|'quarterly'|'yearly';status:string;
 cancellation_effective_date:string|null;start_date:string;end_date:string;
 paid_total_cents:number;paid_count:number;active_days:number;
 average_payment_cents:number|null;first_payment_date:string|null;last_payment_date:string|null;
};
export type ArchiveData={today:string;contracts:ArchivedContract[]};

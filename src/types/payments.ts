export type PaymentEvent={id:string;contract_id:string;name:string;day:string;period_start_date:string;amount_cents:number;billing_interval:string;kind:'forecast'|'paid'};
export type PaymentOverview={today:string;events:PaymentEvent[];months:{month:string;amount_cents:number;monthly_cents:number}[];overdue:PaymentEvent[];overdue_cents:number;warnings:string[];upcoming:PaymentEvent[]};

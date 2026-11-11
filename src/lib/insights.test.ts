import {expect,it} from 'vitest';
import {insightMetrics} from './insights';
import type {Contract} from '../types/contracts';
import type {PaymentOverview,PaymentEvent} from '../types/payments';
const contract=(extra:Partial<Contract>={}):Contract=>({id:'one',name:'Test',start_date:'2026-01-01',end_date:'2026-12-01',status:'active',renewal_rule:'monthly',billing_interval:'monthly',price_cents:1000,...extra} as Contract);
const event=(day:string,amount_cents:number,billing_interval='monthly',kind:PaymentEvent['kind']='forecast'):PaymentEvent=>({id:day,contract_id:'one',name:'Test',day,amount_cents,billing_interval,kind,period_start_date:day});
const overview=(extra:Partial<PaymentOverview>={}):PaymentOverview=>({today:'2026-11-11',months:[{month:'2026-11-01',amount_cents:1000,monthly_cents:0},{month:'2026-12-01',amount_cents:13300,monthly_cents:0}],events:[event('2026-11-20',1000),event('2026-12-20',1000),event('2026-12-15',12000,'yearly'),event('2026-12-01',300,'quarterly')],overdue:[],overdue_cents:0,warnings:[],upcoming:[],...extra});
it('summiert fällige Beiträge und alle Abrechnungsrhythmen, ohne bezahlte oder außerhalb liegende Zahlungen',()=>{
 const data=overview();data.events.push(event('2026-11-01',999),event('2026-11-12',999,'monthly','paid'),event('2027-01-01',999));
 const result=insightMetrics([contract(),contract({billing_interval:'yearly',price_cents:12000}),contract({billing_interval:'quarterly',price_cents:300})],data);
 expect(result.total).toBe(14300);expect(result.peak?.month).toBe('2026-12-01');
 expect(result.comparison).toBe(2100);
 expect(result.rhythm).toEqual({monthly:2000,quarterly:300,yearly:12000});
 expect(Object.values(result.rhythm).reduce((a,b)=>a+b,0)).toBe(result.total);
});
it('berücksichtigt laufende Kündigungen, aber keine geplanten, archivierten oder beendeten Verträge im aktuellen Vergleich',()=>{
 const contracts=[contract(),contract({status:'cancelled',cancellation_effective_date:'2026-12-01'}),contract({start_date:'2026-12-01'}),contract({status:'archived'}),contract({status:'cancelled',cancellation_effective_date:'2026-11-11'}),contract({renewal_rule:'none',end_date:'2026-11-10'})];
 const result=insightMetrics(contracts,overview());expect(result.current).toHaveLength(2);expect(result.comparison).toBe(2000);
});
it('liefert ohne Daten keinen erfundenen teuersten Monat und bei Gleichstand den ersten Monat',()=>{
 expect(insightMetrics([],overview({months:[],events:[]}))).toMatchObject({total:0,peak:null,comparison:0});
 const data=overview();data.months[1].amount_cents=1000;expect(insightMetrics([],data).peak?.month).toBe('2026-11-01');
});

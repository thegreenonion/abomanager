import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paymentForecast,dailyPaymentForecast,type PlannedContract} from './forecast.ts';
import {firstContractEnd} from '../shared/calendar.ts';
const base:PlannedContract={start_date:'2024-01-31',end_date:'2028-01-31',notice_period:14,notice_unit:'days',renewal_rule:'monthly',price_cents:1099,billing_interval:'monthly'};
test('21-Tage-Vorschau umfasst heute bis Tag 20, summiert Beiträge und berücksichtigt Vertragsenden',()=>{
 const forecast=dailyPaymentForecast([
  {...base,start_date:'2024-11-08',billing_interval:'yearly',price_cents:1000000},
  {...base,start_date:'2026-11-08',price_cents:100},
  {...base,start_date:'2026-11-28',price_cents:200},
  {...base,start_date:'2026-11-29',price_cents:300},
  {...base,start_date:'2024-11-09',end_date:'2025-11-09',renewal_rule:'none',price_cents:400}
 ],'2026-11-08');
 assert.equal(forecast.length,21);assert.equal(forecast[0].day,'2026-11-08');assert.equal(forecast[20].day,'2026-11-28');
 assert.equal(forecast[0].amount_cents,1000100);assert.equal(forecast[20].amount_cents,200);
 assert.equal(forecast.reduce((sum,p)=>sum+p.amount_cents,0),1000300);
});
test('Tagesvorschau über Schaltjahres- und Monatsgrenze mit ursprünglichem Ankertag',()=>{
 const forecast=dailyPaymentForecast([base],'2024-02-20');
 assert.equal(forecast.find(p=>p.day==='2024-02-29')?.amount_cents,1099);
 assert.equal(forecast.find(p=>p.day==='2024-03-01')?.amount_cents,0);
 assert.ok(dailyPaymentForecast([],'2026-12-25').every(p=>p.amount_cents===0));
});
test('Vorschau summiert Centbeträge und erhält monatliche Ankertage',()=>{
 const forecast=paymentForecast([base,{...base,price_cents:101}],'2026-11-08');
 assert.equal(forecast.length,12);assert.equal(forecast[0].month,'2026-11-01');
 assert.ok(forecast.every(point=>point.amount_cents===1200));
});
test('Jahresbeiträge, Schaltjahr und vierteljährliche Beiträge',()=>{
 const forecast=paymentForecast([{...base,start_date:'2024-02-29',billing_interval:'yearly',price_cents:3590},{...base,billing_interval:'quarterly',price_cents:300}],'2028-01-01');
 assert.equal(forecast[0].amount_cents,300);assert.equal(forecast[1].amount_cents,3590);assert.equal(forecast[2].amount_cents,0);assert.equal(forecast[3].amount_cents,300);
});
test('Befristete und zukünftig beginnende Verträge',()=>{
 const forecast=paymentForecast([{...base,end_date:'2026-11-30',renewal_rule:'none'},{...base,start_date:'2027-01-01',price_cents:500}],'2026-11-08');
 assert.equal(forecast[0].amount_cents,1099);assert.equal(forecast[1].amount_cents,0);assert.equal(forecast[2].amount_cents,500);
 assert.ok(paymentForecast([],'2026-11-08').every(point=>point.amount_cents===0));
});
test('Synopsis Pro: zukünftiger Jahresvertrag hat eine volle Jahreszahlung ab Vertragsbeginn',()=>{
 const contract:PlannedContract={...base,start_date:'2026-11-10',end_date:'2026-12-10',price_cents:1000000,billing_interval:'yearly',renewal_rule:'monthly'};
 const forecast=paymentForecast([contract],'2026-11-08');
 assert.equal(forecast[0].amount_cents,1000000);
 assert.equal(forecast[1].amount_cents,0);
 assert.equal(forecast.reduce((sum,point)=>sum+point.amount_cents,0),1000000);
 const later=paymentForecast([{...contract,start_date:'2027-01-10'}],'2026-11-08');
 assert.equal(later[0].amount_cents,0);assert.equal(later[1].amount_cents,0);assert.equal(later[2].amount_cents,1000000);
});
test('Nur Fälligkeiten ab heute: vergangene Jahreszahlung entfällt, heutige bleibt',()=>{
 const annual={...base,start_date:'2024-11-01',price_cents:1000000,billing_interval:'yearly'};
 const forecast=paymentForecast([annual],'2026-11-08');
 assert.equal(forecast[0].amount_cents,0);
 assert.equal(forecast.reduce((sum,point)=>sum+point.amount_cents,0),0);
 assert.equal(paymentForecast([annual],'2026-11-01')[0].amount_cents,1000000);
 assert.equal(paymentForecast([{...base,start_date:'2024-11-01'}],'2026-11-08')[0].amount_cents,0);
});
test('Automatisches erstes Vertragsende für monatlich, vierteljährlich und jährlich',()=>{
 assert.equal(firstContractEnd('2026-11-10','monthly'),'2026-12-10');
 assert.equal(firstContractEnd('2026-11-10','yearly'),'2027-11-10');
 assert.equal(firstContractEnd('2024-01-31','monthly'),'2024-02-29');
 assert.equal(firstContractEnd('2024-02-29','yearly'),'2025-02-28');
 assert.equal(firstContractEnd('2026-01-31','quarterly'),'2026-04-30');
 assert.equal(firstContractEnd('','monthly'),'');
});

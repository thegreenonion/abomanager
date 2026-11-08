import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paymentOverview} from './payment-overview.ts';
const base={id:'a',name:'Abo',provider:'Anbieter',price_cents:12000,billing_interval:'monthly',start_date:'2024-01-31',end_date:'2024-02-29',renewal_rule:'monthly' as const,notice_period:7,notice_unit:'days' as const};
test('Kalender behält Monatsanker, Schaltjahr und erste Zahlung bei',()=>{
 const result=paymentOverview([base],[],'2024-01-31');
 assert.deepEqual(result.events.slice(0,3).map(e=>e.day),['2024-01-31','2024-02-29','2024-03-31']);
 assert.equal(result.events.length,12);
});
test('Quartals- und Jahresbeiträge bleiben volle Abbuchungen, Vergleich verteilt sie',()=>{
 const result=paymentOverview([{...base,billing_interval:'quarterly'},{...base,id:'b',billing_interval:'yearly'}],[],'2024-01-01');
 assert.equal(result.events.length,5);
 assert.equal(result.months[0].amount_cents,24000);
 assert.equal(result.months[1].amount_cents,0);
 assert.equal(result.months[1].monthly_cents,5000);
});
test('Buchungen ersetzen Prognosen und bezahlte Beiträge sind nicht erneut fällig',()=>{
 const result=paymentOverview([base],[{id:'p',contract_id:'a',due_date:'2024-01-31',amount_cents:9999,paid_at:'2024-01-31T10:00:00Z',is_example:true},{id:'q',contract_id:'a',due_date:'2024-02-29',amount_cents:11000,paid_at:null,is_example:false}],'2024-01-31');
 assert.equal(result.events.length,12);
 assert.equal(result.events[0].kind,'paid');assert.equal(result.events[0].is_example,true);
 assert.equal(result.months[0].amount_cents,0);
 assert.equal(result.events[1].kind,'recorded');assert.equal(result.months[1].amount_cents,11000);
});
test('Keine vergangenen Termine, keine Beiträge nach festem Ende, geplante Starts berücksichtigt',()=>{
 const result=paymentOverview([{...base,renewal_rule:'none'},{...base,id:'b',start_date:'2024-04-15',end_date:'2024-05-15',renewal_rule:'none'}],[],'2024-02-15');
 assert.deepEqual(result.events.map(e=>e.day),['2024-04-15']);
 assert.equal(result.months[1].monthly_cents,0);
 assert.equal(result.months[2].monthly_cents,12000);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {duePayments} from './payment-sync.ts';
import {paymentOverview,type PaymentContract,type Booking} from './payment-overview.ts';

const contract:PaymentContract={id:'a',name:'Test',provider:'Test',price_cents:2900,billing_interval:'monthly',status:'active',start_date:'2024-01-31',end_date:'2024-02-29',notice_period:7,notice_unit:'days',renewal_rule:'monthly'};
test('Automatische Zahlungen holen verstrichene Tage nach und erhalten Monatsanker',()=>{
 assert.deepEqual(duePayments([contract],[],'2024-03-31').map(p=>p.day),['2024-01-31','2024-02-29','2024-03-31']);
 assert.equal(duePayments([contract],[],'2024-01-30').length,0);
});
test('Jahr, Quartal, feste Abbuchungstage und exklusive Enden',()=>{
 assert.deepEqual(duePayments([{...contract,billing_interval:'yearly',start_date:'2024-02-29'}],[],'2025-02-28').map(p=>p.day),['2024-02-29','2025-02-28']);
 assert.deepEqual(duePayments([{...contract,billing_interval:'quarterly',billing_day:1}],[],'2024-07-01').map(p=>p.day),['2024-01-31','2024-04-01','2024-07-01']);
 for(const c of [{...contract,renewal_rule:'none' as const},{...contract,status:'cancelled'}])assert.deepEqual(duePayments([c],[],'2025-01-01').map(p=>p.day),['2024-01-31']);
 assert.equal(duePayments([{...contract,status:'archived'}],[],'2025-01-01').length,0);
});
test('Vorhandene Zahlungen und bereits verarbeitete Tage werden nicht erneut gebucht',()=>{
 const b:Booking={id:'b',contract_id:'a',period_start_date:'2024-01-31',paid_at:'2024-02-01T12:00:00Z',amount_cents:2900};
 assert.equal(duePayments([contract],[b],'2024-01-31').length,0);
 assert.deepEqual(duePayments([{...contract,payments_synced_through:'2024-02-29'}],[],'2024-03-31').map(p=>p.day),['2024-03-31']);
});
test('Gespeicherte Zahlungen verwenden paid_at, Prognosen weiterhin berechnete Termine',()=>{
 const b:Booking={id:'b',contract_id:'a',period_start_date:'2024-01-31',paid_at:'2024-02-01T23:30:00Z',amount_cents:2900};
 const overview=paymentOverview([contract],[b],'2024-02-02');
 assert.equal(overview.events.find(e=>e.id==='b')?.day,'2024-02-02');
 assert.equal(overview.upcoming[0].day,'2024-02-29');
});

test('Inkrementeller Abgleich behält feste Abbuchungstage und Schaltjahresanker',()=>{
 assert.deepEqual(duePayments([{...contract,billing_day:1,payments_synced_through:'2024-04-01'}],[],'2024-05-01').map(p=>p.day),['2024-05-01']);
 assert.deepEqual(duePayments([{...contract,billing_interval:'quarterly',billing_day:31,payments_synced_through:'2024-04-30'}],[],'2024-07-31').map(p=>p.day),['2024-07-31']);
 assert.deepEqual(duePayments([{...contract,start_date:'2024-02-29',billing_interval:'yearly',payments_synced_through:'2025-02-28'}],[],'2028-02-29').map(p=>p.day),['2026-02-28','2027-02-28','2028-02-29']);
 assert.equal(duePayments([{...contract,payments_synced_through:'2024-03-31'}],[],'2024-03-31').length,0);
});

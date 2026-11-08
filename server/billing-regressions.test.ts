import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paymentOverview,type Booking,type PaymentContract} from './payment-overview.ts';
import {deadline,elapsedDays,nextPayment,currentTerm} from './dates.ts';
import {cancellationInfo} from './reminders.ts';
import {renewalAfterBillingChange} from '../shared/calendar.ts';
const c:PaymentContract={id:'a',name:'A',provider:'A',price_cents:10000,billing_interval:'monthly',start_date:'2026-01-10',end_date:'2027-01-10',renewal_rule:'monthly',notice_period:14,notice_unit:'days'};
const booking=(values:Partial<Booking>={}):Booking=>({id:'p',contract_id:'a',due_date:'2026-11-08',amount_cents:10000,paid_at:'2026-11-08T00:00:00Z',is_example:false,...values});
test('Verschobene und vorzeitig bezahlte Buchungen ersetzen denselben Abrechnungszeitraum',()=>{
 const result=paymentOverview([c],[booking()],'2026-11-09');
 assert.equal(result.months[0].amount_cents,0);assert.equal(result.daily_forecast.reduce((s,p)=>s+p.amount_cents,0),0);
 assert.equal(result.next_payments[0].day,'2026-12-10');
});
test('Explizite Periodenzuordnung funktioniert auch bei Verschiebung über Monatsgrenzen',()=>{
 const result=paymentOverview([c],[booking({due_date:'2026-12-05',period_start_date:'2026-11-10'})],'2026-11-01');
 assert.equal(result.months[0].amount_cents,0);
 assert.equal(result.events.filter(e=>e.day==='2026-11-10').length,0);
 assert.equal(result.months[1].amount_cents,10000);
});
test('Ein fester vorausbezahlter Vertragsmonat erzeugt exakt einen Beitrag',()=>{
 const result=paymentOverview([{...c,start_date:'2026-01-01',end_date:'2026-02-01',renewal_rule:'none'}],[],'2026-01-01');
 assert.deepEqual(result.events.map(e=>e.day),['2026-01-01']);
 assert.equal(result.months[1].monthly_cents,0);
});
test('Fünf nächste Ereignisse können denselben Vertrag mehrfach enthalten',()=>{
 const result=paymentOverview([c,{...c,id:'b',billing_interval:'yearly',start_date:'2026-12-25'}],[],'2026-11-01');
 assert.deepEqual(result.upcoming.slice(0,3).map(e=>e.day),['2026-11-10','2026-12-10','2026-12-25']);
});
test('Nächste Jahreszahlung bleibt außerhalb des Diagrammzeitraums sichtbar',()=>{
 const result=paymentOverview([{...c,billing_interval:'yearly',start_date:'2024-11-10'}],[],'2026-11-11');
 assert.equal(result.events.length,0);assert.equal(result.next_payments[0].day,'2027-11-10');
});
test('Teilzahlungen erzeugen nur den unbezahlten Rest, offene Raten werden nicht doppelt addiert',()=>{
 const result=paymentOverview([c],[booking({amount_cents:3000,booking_kind:'partial'}),booking({id:'q',due_date:'2026-11-12',amount_cents:2000,paid_at:null,booking_kind:'partial'})],'2026-11-09');
 assert.equal(result.months[0].amount_cents,7000);
 assert.equal(result.events.find(e=>e.kind==='forecast')?.amount_cents,5000);
});
test('Doppelte Referenzen zählen einmal; gleiche Teilbeträge mit eigenen Referenzen zählen separat',()=>{
 const first=booking({external_reference:'bank-1',booking_kind:'partial',amount_cents:2000});
 const result=paymentOverview([c],[first,{...first,id:'duplicate'},{...first,id:'second',external_reference:'bank-2'}],'2026-11-09');
 assert.equal(result.months[0].amount_cents,6000);assert.equal(result.warnings.length,1);
});
test('Mehrere vollständige Legacy-Buchungen werden als Konflikt sichtbar',()=>{
 const result=paymentOverview([c],[booking(),booking({id:'q'})],'2026-11-08');
 assert.equal(result.warnings.length,1);assert.equal(result.months[0].amount_cents,0);
});
test('Offene Buchungen bleiben nach Kündigung und nach ihrem Fälligkeitsdatum sichtbar',()=>{
 const result=paymentOverview([{...c,status:'cancelled',end_date:'2026-10-01'}],[booking({paid_at:null,due_date:'2026-10-10'}),booking({id:'q',paid_at:null,due_date:'2026-11-20'})],'2026-11-08');
 assert.equal(result.overdue_cents,10000);assert.equal(result.months[0].amount_cents,10000);assert.equal(result.upcoming[0].kind,'recorded');
});
test('Gekündigte laufende Verträge erzeugen Beiträge bis zum Ende, niemals darüber hinaus',()=>{
 const result=paymentOverview([{...c,status:'cancelled',end_date:'2026-12-10'}],[],'2026-11-01');
 assert.deepEqual(result.events.map(e=>e.day),['2026-11-10']);assert.equal(result.months[1].monthly_cents,10000);assert.equal(result.months[2].monthly_cents,0);
});
test('Ende der laufenden Periode und gebundene Verlängerung bleiben getrennt',()=>{
 const terms={...c,end_date:'2026-11-20',renewal_rule:'yearly' as const};
 const info=cancellationInfo(terms,'2026-11-08');
 assert.equal(currentTerm(terms,'2026-11-08'),'2026-11-20');assert.equal(info.cancellation_end_date,'2027-11-20');assert.equal(info.renewal_committed,true);
});
test('Laufzeit stoppt am exklusiven Vertragsende und zählt vollständig verstrichene Tage',()=>{
 assert.equal(elapsedDays({...c,start_date:'2026-01-01',end_date:'2026-02-01',renewal_rule:'none'},'2026-11-08'),31);
 assert.equal(elapsedDays(c,'2026-01-10'),0);assert.equal(elapsedDays(c,'2026-01-09'),0);
});
test('Fester Abbuchungstag erhält Startzahlung, Quartalsrhythmus und Monatsendbegrenzung',()=>{
 assert.equal(nextPayment('2026-01-15','monthly','2026-01-15',1),'2026-01-15');
 assert.equal(nextPayment('2026-01-15','monthly','2026-01-16',1),'2026-02-01');
 assert.equal(nextPayment('2024-01-15','monthly','2024-02-01',31),'2024-02-29');
 assert.equal(nextPayment('2026-01-15','quarterly','2026-01-16',1),'2026-04-01');
});
test('Fester Kündigungstag im letzten Laufzeitmonat liegt immer vor dem Ende',()=>{
 assert.equal(deadline('2026-12-01',{...c,notice_rule:'month_day',notice_day:10}),'2026-11-10');
 assert.equal(deadline('2024-03-01',{...c,notice_rule:'month_day',notice_day:31}),'2024-02-29');
 assert.equal(deadline('2026-11-20',{...c,notice_rule:'month_day',notice_day:31}),'2026-11-19');
});
test('Auswahl jährlicher Abrechnung setzt die Verlängerung im Formular auf jährlich',()=>{
 assert.equal(renewalAfterBillingChange('yearly','monthly'),'yearly');
 assert.equal(renewalAfterBillingChange('yearly','none'),'yearly');
 assert.equal(renewalAfterBillingChange('monthly','none'),'none');
});

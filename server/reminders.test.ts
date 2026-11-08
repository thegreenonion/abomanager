import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cancellationInfo} from './reminders.ts';
import {addDays,type Terms} from './dates.ts';
const terms:Terms={start_date:'2024-01-31',end_date:'2026-01-31',notice_period:14,notice_unit:'days',renewal_rule:'yearly'};
test('Letzter Kündigungstag und Vertragsende sind getrennt; Stichtag bleibt offen',()=>{
 const info=cancellationInfo(terms,'2026-01-17');
 assert.equal(info.current_end_date,'2026-01-31');assert.equal(info.cancellation_deadline,'2026-01-17');assert.equal(info.previous_deadline,null);
 assert.equal(addDays(info.cancellation_deadline,-30),'2025-12-18');
});
test('Verstrichene Frist verlängert jährlich und erhält die vorherige Frist',()=>{
 const info=cancellationInfo(terms,'2026-01-18');
 assert.equal(info.current_end_date,'2026-01-31');assert.equal(info.cancellation_end_date,'2027-01-31');assert.equal(info.cancellation_deadline,'2027-01-17');assert.equal(info.previous_deadline,'2026-01-17');
});
test('Monatliche Verlängerung und Monatsfristen behalten Ankertage',()=>{
 const info=cancellationInfo({...terms,renewal_rule:'monthly',notice_unit:'months',notice_period:1},'2026-02-01');
 assert.equal(info.current_end_date,'2026-02-28');assert.equal(info.cancellation_end_date,'2026-03-31');assert.equal(info.cancellation_deadline,'2026-02-28');assert.equal(info.previous_deadline,'2026-01-28');
});
test('Wochenfrist über Schaltjahr; ohne Verlängerung bleibt eine verstrichene Frist sichtbar',()=>{
 const info=cancellationInfo({...terms,end_date:'2024-03-14',renewal_rule:'none',notice_unit:'weeks',notice_period:2},'2024-03-02');
 assert.equal(info.cancellation_deadline,'2024-02-29');assert.equal(info.current_end_date,'2024-03-14');
});

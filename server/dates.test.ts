import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addMonths,addDays,currentTerm,deadline,nextPayment,type Terms} from './dates.ts';
test('Monatsenden und Schaltjahre',()=>{assert.equal(addMonths('2024-01-31',1),'2024-02-29');assert.equal(addMonths('2025-01-31',1),'2025-02-28');assert.equal(addMonths('2024-02-29',12),'2025-02-28');assert.equal(addDays('2024-03-01',-1),'2024-02-29');});
test('Zahlungstermine behalten ursprünglichen Monatstag',()=>{assert.equal(nextPayment('2024-01-31','monthly','2024-03-01'),'2024-03-31');assert.equal(nextPayment('2024-02-29','yearly','2028-02-01'),'2028-02-29');assert.equal(nextPayment('2026-01-31','quarterly','2026-02-01'),'2026-04-30');});
const terms:Terms={start_date:'2025-01-31',end_date:'2026-01-31',notice_period:1,notice_unit:'months',renewal_rule:'monthly'};
test('Frist und automatische Verlängerung einschließlich Stichtag',()=>{assert.equal(deadline(terms.end_date,terms),'2025-12-31');assert.equal(currentTerm(terms,'2025-12-31'),'2026-01-31');assert.equal(currentTerm(terms,'2026-01-01'),'2026-01-31');assert.equal(currentTerm(terms,'2026-02-01'),'2026-02-28');assert.equal(currentTerm({...terms,renewal_rule:'none'},'2026-04-01'),'2026-01-31');});
test('Tages- und Wochenfristen',()=>{assert.equal(deadline('2026-03-01',{...terms,notice_unit:'days',notice_period:1}),'2026-02-28');assert.equal(deadline('2026-03-01',{...terms,notice_unit:'weeks',notice_period:2}),'2026-02-15');});

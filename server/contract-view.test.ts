import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contractView} from './contract-view.ts';
const contract={status:'active',billing_interval:'yearly',reminder_days:[30,14,7],start_date:'2026-07-11',end_date:'2027-04-07',notice_period:3,notice_unit:'days' as const,renewal_rule:'yearly' as const};
test('1Password: nächste Jahreszahlung bleibt bei automatischer Verlängerung sichtbar',()=>{
 const view=contractView(contract,'2026-11-08');
 assert.equal(view.next_payment,'2027-07-11');
 assert.equal(view.current_end_date,'2027-04-07');
 assert.equal(view.cancellation_deadline,'2027-04-04');
});
test('Ohne Verlängerung oder bei gekündigtem Vertrag keine Zahlung nach Vertragsende',()=>{
 assert.equal(contractView({...contract,renewal_rule:'none'},'2026-11-08').next_payment,null);
 assert.equal(contractView({...contract,status:'cancelled'},'2026-11-08').next_payment,null);
 assert.equal(contractView({...contract,renewal_rule:'none',end_date:'2027-07-12'},'2026-11-08').next_payment,'2027-07-11');
});

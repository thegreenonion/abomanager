import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractContract,parseDocumentMoney} from './imports/extract-contract.ts';
import {analyzePdf} from './imports/analyze-pdf.ts';
import {textPdf} from './imports/pdf-fixture.ts';
import type {ImportError} from './imports/errors.ts';
const extract=(...lines:string[])=>extractContract([{page:1,lines}]);
test('Geldbeträge: exakte Centwerte, EUR-Formate und Grenzen',()=>{
 for(const [raw,expected] of [['12,99',1299],['1.234,56',123456],['1,234.56',123456],['1 234,56',123456],['1\u202f234,56',123456],['12 34,56',null],['-19,99',null],['10000',1000000],['0,01',1],['1.000',100000],['0',null],['1,234,5',null],['1000001',null]] as const)assert.equal(parseDocumentMoney(raw),expected,raw);
});
test('Ausdrückliche Vertragswerte, Bruttobeitrag, Frist und Verlängerung mit Quellen',()=>{
 const r=extract('Vertrag','Anbieter: Beispiel GmbH','Tarif: Pro','Vertragsbeginn: 31.01.2024','Vertragsende: 31.01.2026','Monatlicher Beitrag brutto: 12,99 EUR','Kündigungsfrist: 14 Tage vor Ende','Automatische Verlängerung um einen Monat');
 assert.equal(r.draft.provider,'Beispiel GmbH');assert.equal(r.draft.name,'Pro');assert.equal(r.draft.price_cents,1299);assert.equal(r.draft.billing_interval,'monthly');assert.equal(r.draft.notice_period,14);assert.equal(r.draft.notice_unit,'days');assert.equal(r.draft.renewal_rule,'monthly');assert.equal(r.draft.end_date,'2026-01-31');assert.equal(r.fields.price_cents?.candidates[0].sources[0].page,1);
});
test('Monats-, Quartals- und Jahresbeiträge werden nicht monatlich umgerechnet',()=>{
 for(const [label,expected] of [['Monatlich','monthly'],['Vierteljährlich','quarterly'],['Jährlich','yearly']] as const){const r=extract(`${label} brutto: 100,00 EUR`);assert.equal(r.draft.billing_interval,expected);assert.equal(r.draft.price_cents,10000);}
});
test('Rechnungsdatum, Leistungszeitraum und Empfänger sind keine Vertragsdaten',()=>{
 const r=extract('Rechnung','Rechnungsempfänger: Max Muster','Rechnungsdatum: 01.11.2026','Leistungszeitraum: 01.11.2026 bis 30.11.2026','Gesamtbetrag brutto: 19,99 EUR');
 assert.equal(r.draft.start_date,undefined);assert.equal(r.draft.provider,undefined);assert.equal(r.draft.notice_period,undefined);assert.equal(r.draft.renewal_rule,undefined);assert.equal(r.fields.price_cents?.status,'suggested');assert.equal(r.fields.notice_period?.status,'missing');
});
test('Mehrere Beiträge bleiben mehrdeutig; Steuer- und Einmalbeträge werden nicht blind übernommen',()=>{
 const r=extract('Monatlich brutto: 19,99 EUR','Monatlich brutto: 29,99 EUR');assert.equal(r.draft.price_cents,undefined);assert.equal(r.fields.price_cents?.status,'ambiguous');
 const complex=extract('Rechnung','Einrichtungsgebühr einmalig: 99,00 EUR','Gesamtbetrag brutto: 119,00 EUR');assert.equal(complex.draft.price_cents,undefined);assert.ok(complex.warnings.length);
 const net=extract('Monatlich netto: 10,00 EUR','Umsatzsteuer: 1,90 EUR');assert.equal(net.draft.price_cents,undefined);
});
test('Mindestlaufzeit hat Vorrang vor Zahlungsrhythmus, Datumsableitungen bleiben Vorschläge',()=>{
 const r=extract('Vertragsbeginn: 31.01.2024','Monatlich brutto: 10,00 EUR','Mindestlaufzeit: 24 Monate');assert.equal(r.draft.end_date,'2026-01-31');assert.equal(r.fields.end_date?.status,'suggested');
 assert.equal(extract('Vertragsbeginn: 29.02.2024','Jährlich brutto: 100,00 EUR').draft.end_date,'2025-02-28');
 assert.equal(extract('Vertragsende: 31.01.2026 inklusive').draft.end_date,'2026-02-01');
 assert.equal(extract('Vertragsbeginn: 31.02.2026').draft.start_date,undefined);
});
test('Explizite fehlende Verlängerung bleibt bei jährlicher Abrechnung erhalten',()=>{
 const r=extract('Jährlich brutto: 100,00 EUR','Keine automatische Verlängerung');assert.equal(r.draft.renewal_rule,'none');assert.equal(r.fields.renewal_rule?.status,'recognized');
});
test('Feste Kündigungs- und Abbuchungstage; widersprüchliche Kündigungsregeln',()=>{
 const r=extract('Kündigung bis zum 10. des Monats','Abbuchung am 1. jedes Monats');assert.equal(r.draft.notice_day,10);assert.equal(r.draft.notice_rule,'month_day');assert.equal(r.draft.billing_day,1);
 const conflict=extract('Kündigungsfrist: 2 Wochen vor Ende','Kündigung bis zum 10. des Monats');assert.equal(conflict.draft.notice_rule,undefined);assert.equal(conflict.fields.notice_rule?.status,'ambiguous');
});
test('Mehrere Laufzeiten oder Vertragsdaten werden nicht still ausgewählt',()=>{
 const r=extract('Vertragsbeginn: 01.01.2026','Mindestlaufzeit: 12 Monate','Mindestlaufzeit: 24 Monate');assert.equal(r.fields.end_date?.status,'ambiguous');assert.equal(r.draft.end_date,undefined);
});
test('Getrennte Preis-/Abrechnungsfelder, Leerzeichen in Tausenderbeträgen und negative Beträge',()=>{
 const separate=extract('Preis brutto: 19,99 EUR','Abrechnung: jährlich');assert.equal(separate.draft.price_cents,1999);assert.equal(separate.draft.billing_interval,'yearly');
 assert.equal(extract('Monatlich brutto: 1 234,56 EUR').draft.price_cents,123456);
 assert.equal(extract('Monatlich brutto: -19,99 EUR').draft.price_cents,undefined);
 assert.equal(extract('Preis: 10,00 EUR / Monat').draft.billing_interval,'monthly');
});
test('Nicht unterstützte Regeln und Empfänger-Firmen werden nicht als sichere Vertragswerte ausgegeben',()=>{
 const unsupported=extract('Automatische Verlängerung um 21 Monate');assert.equal(unsupported.draft.renewal_rule,undefined);assert.ok(unsupported.warnings.length);
 const notice=extract('Kündigungsfrist: 3 Monate zum Quartalsende');assert.equal(notice.draft.notice_rule,undefined);assert.ok(notice.warnings.length);
 assert.equal(extract('Rechnung','Rechnungsempfänger:','Kundenfirma GmbH','Straße 1').draft.provider,undefined);
});
test('PDF-Worker liest synthetische Text-PDF, Seiten und Zeilen lokal aus',async()=>{
 const r=await analyzePdf(textPdf([['Vertrag','Anbieter: Beispiel GmbH','Tarif: Pro','Vertragsbeginn: 31.01.2024','Monatlich brutto: 12,99 EUR'],[]]));assert.equal(r.draft.provider,'Beispiel GmbH');assert.equal(r.draft.price_cents,1299);assert.equal(r.page_count,2);assert.ok(r.warnings.some(w=>w.includes('Seiten 2')));
});
test('PDF-Worker meldet fehlenden Text, zu viele Seiten, Passwort und defekte Dateien',async()=>{
 for(const [pdf,code] of [[textPdf([[]]),'NO_TEXT'],[textPdf(Array.from({length:51},()=>['Text'])),'TOO_MANY_PAGES'],[textPdf([['Geheim']],true),'PASSWORD_REQUIRED'],[new TextEncoder().encode('%PDF-defekt'),'INVALID_PDF']] as const)await assert.rejects(analyzePdf(pdf),(e:ImportError)=>e.code===code,code);
});
test('PDF-Worker kann vor und während der Verarbeitung abgebrochen werden und hat ein Zeitlimit',async()=>{
 const controller=new AbortController();controller.abort();await assert.rejects(analyzePdf(textPdf([['Test']]),controller.signal),(e:ImportError)=>e.code==='ABORTED');
 const active=new AbortController(),promise=analyzePdf(textPdf([['Vertrag Beispiel']]),active.signal);active.abort();await assert.rejects(promise,(e:ImportError)=>e.code==='ABORTED');
 await assert.rejects(analyzePdf(textPdf([['Vertrag Beispiel']]),undefined,1),(e:ImportError)=>e.code==='TIMEOUT');
});

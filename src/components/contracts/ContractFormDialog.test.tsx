import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ContractFormDialog} from './ContractFormDialog';
import {PdfImportDialog} from './PdfImportDialog';
import type {ContractInput} from '../../../shared/contract-input';
import type {ContractExtraction} from '../../../shared/contract-import';
const initial:ContractInput={name:'Beispiel Pro',provider:'Beispiel GmbH',price_cents:12000,billing_interval:'yearly',category:'Software',start_date:'2026-01-01',end_date:'2028-01-01',notice_period:14,notice_unit:'days',notice_rule:'relative',notice_day:null,renewal_rule:'none',reminder_days:[30,14,7],billing_day:null};
const extraction:ContractExtraction={document_kind:'contract',page_count:1,draft:initial,fields:{provider:{status:'recognized',candidates:[{value:'Beispiel GmbH',sources:[{page:1,text:'Anbieter: Beispiel GmbH'}]}]}},warnings:[]};
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('Prüfung importierter Vertragsdaten',()=>{
 it('übernimmt erkannte Werte ohne Speichern und erhält ausdrückliches Ende sowie fehlende Verlängerung',()=>{
  const fetch=vi.fn();vi.stubGlobal('fetch',fetch);render(<ContractFormDialog initial={initial} extraction={extraction} onClose={vi.fn()} onSaved={vi.fn()}/>);
  expect((screen.getByLabelText('Automatische Verlängerung') as HTMLSelectElement).value).toBe('none');expect((screen.getByLabelText('Erstes Vertragsende') as HTMLInputElement).value).toBe('2028-01-01');expect(fetch).not.toHaveBeenCalled();
 });
 it('lässt fehlende Pflichtangaben offen und setzt keine 14-Tage-Frist ein',()=>{
  render(<ContractFormDialog initial={{name:'Rechnung'}} extraction={{...extraction,draft:{name:'Rechnung'},fields:{}}} onClose={vi.fn()} onSaved={vi.fn()}/>);
  expect((screen.getByLabelText('Abrechnung') as HTMLSelectElement).value).toBe('');expect((screen.getByLabelText('Kündigungsregel') as HTMLSelectElement).value).toBe('');expect((screen.getByLabelText('Automatische Verlängerung') as HTMLSelectElement).value).toBe('');
 });
 it('speichert erst nach Bestätigung und erhält Korrekturen nach einem Fehler',async()=>{
  const fetch=vi.fn().mockResolvedValueOnce({ok:false,json:async()=>({error:'Datenbank nicht erreichbar.'})}).mockResolvedValueOnce({ok:true,json:async()=>({id:'new'})});vi.stubGlobal('fetch',fetch);const saved=vi.fn();const user=userEvent.setup();
  render(<ContractFormDialog initial={initial} extraction={extraction} onClose={vi.fn()} onSaved={saved}/>);
  await user.clear(screen.getByLabelText('Anbieter'));await user.type(screen.getByLabelText('Anbieter'),'Korrigiert');
  fireEvent.submit(screen.getByRole('button',{name:'Vertrag speichern'}).closest('form')!);expect(fetch).not.toHaveBeenCalled();
  await user.click(screen.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Vertrag speichern'}));
  await screen.findByText('Datenbank nicht erreichbar.');expect((screen.getByLabelText('Anbieter') as HTMLInputElement).value).toBe('Korrigiert');
  await user.click(screen.getByRole('button',{name:'Vertrag speichern'}));await waitFor(()=>expect(saved).toHaveBeenCalledTimes(1));
  const payload=JSON.parse(fetch.mock.calls[1][1].body);expect(payload.provider).toBe('Korrigiert');expect(payload.price_cents).toBe(12000);expect(payload.renewal_rule).toBe('none');
 });
 it('verhindert doppeltes Absenden während der Speicherung',async()=>{
  const fetch=vi.fn().mockReturnValue(new Promise(()=>{}));vi.stubGlobal('fetch',fetch);
  render(<ContractFormDialog initial={initial} onClose={vi.fn()} onSaved={vi.fn()}/>);
  const form=screen.getByRole('button',{name:'Vertrag speichern'}).closest('form')!;fireEvent.submit(form);fireEvent.submit(form);expect(fetch).toHaveBeenCalledTimes(1);
 });
 it('erlaubt Kandidatenauswahl und setzt nach manueller jährlicher Abrechnung die Verlängerung um',async()=>{
  const user=userEvent.setup();const ambiguous:ContractExtraction={...extraction,fields:{price_cents:{status:'ambiguous',candidates:[{value:1999,sources:[]},{value:2999,sources:[]}]}}};
  render(<ContractFormDialog initial={{...initial,billing_interval:'monthly',price_cents:undefined}} extraction={ambiguous} onClose={vi.fn()} onSaved={vi.fn()}/>);
  await user.selectOptions(screen.getByRole('combobox',{name:'Erkannten Wert für Preis auswählen'}),'1');expect((screen.getByLabelText('Preis in Euro') as HTMLInputElement).value).toBe('29,99');
  await user.selectOptions(screen.getByLabelText('Abrechnung'),'yearly');expect((screen.getByLabelText('Automatische Verlängerung') as HTMLSelectElement).value).toBe('yearly');expect((screen.getByLabelText('Erstes Vertragsende') as HTMLInputElement).value).toBe('2028-01-01');
 });
 it('schließt beim Herausziehen einer Textauswahl nicht, beim echten Hintergrundklick schon',()=>{
  const close=vi.fn();render(<ContractFormDialog initial={initial} onClose={close} onSaved={vi.fn()}/>);const dialog=screen.getByRole('dialog');
  vi.spyOn(dialog,'getBoundingClientRect').mockReturnValue({left:0,top:0,right:500,bottom:500,width:500,height:500,x:0,y:0,toJSON:()=>({})});
  fireEvent.pointerDown(screen.getByLabelText('Anbieter'),{button:0,pointerId:1,clientX:50,clientY:50});fireEvent.pointerUp(dialog,{pointerId:1,clientX:600,clientY:600});expect(close).not.toHaveBeenCalled();
  fireEvent.pointerDown(dialog,{button:0,pointerId:2,clientX:600,clientY:600});fireEvent.pointerUp(dialog,{pointerId:2,clientX:600,clientY:600});expect(close).toHaveBeenCalledOnce();
 });
 it('verwendet bei ergänzt­em Vertragsbeginn die ausdrücklich erkannte Mindestlaufzeit',()=>{
  render(<ContractFormDialog initial={{billing_interval:'monthly'}} extraction={{...extraction,draft:{billing_interval:'monthly'},term_months:[24]}} onClose={vi.fn()} onSaved={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText('Vertragsbeginn'),{target:{value:'2024-01-31'}});expect((screen.getByLabelText('Erstes Vertragsende') as HTMLInputElement).value).toBe('2026-01-31');
 });
});
describe('PDF hochladen',()=>{
 it('erkennt ungültige Dateien ohne Serveranfrage',async()=>{
  const fetch=vi.fn();vi.stubGlobal('fetch',fetch);render(<PdfImportDialog onClose={vi.fn()} onExtracted={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText('PDF auswählen oder hier ablegen'),{target:{files:[new File(['Text'],'test.txt',{type:'text/plain'})]}});await screen.findByRole('alert');
  expect(fetch).not.toHaveBeenCalled();expect(screen.getByRole('alert').textContent).toContain('PDF-Format');
 });
 it('übergibt das Ergebnis zur Prüfung, ohne einen Vertrag anzulegen',async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>extraction});vi.stubGlobal('fetch',fetch);const received=vi.fn(),user=userEvent.setup();render(<PdfImportDialog onClose={vi.fn()} onExtracted={received}/>);
  await user.upload(screen.getByLabelText('PDF auswählen oder hier ablegen'),new File(['%PDF-1.4'],'test.pdf',{type:'application/pdf'}));await user.click(screen.getByRole('button',{name:'PDF auslesen'}));
  await waitFor(()=>expect(received).toHaveBeenCalledWith(extraction));expect(fetch).toHaveBeenCalledTimes(1);expect(fetch.mock.calls[0][0]).toBe('/api/contract-imports/extract');
 });
 it('bricht eine laufende Auswertung ab und ignoriert verspätete Antworten',async()=>{
  let resolve!:(value:unknown)=>void;const fetch=vi.fn().mockImplementation(()=>new Promise(r=>{resolve=r;}));vi.stubGlobal('fetch',fetch);const received=vi.fn(),close=vi.fn(),user=userEvent.setup();render(<PdfImportDialog onClose={close} onExtracted={received}/>);
  await user.upload(screen.getByLabelText('PDF auswählen oder hier ablegen'),new File(['%PDF-1.4'],'test.pdf',{type:'application/pdf'}));await user.click(screen.getByRole('button',{name:'PDF auslesen'}));await user.click(screen.getByRole('button',{name:'Auswertung abbrechen'}));
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);resolve({ok:true,json:async()=>extraction});await waitFor(()=>expect(close).toHaveBeenCalledOnce());expect(received).not.toHaveBeenCalled();
 });
});

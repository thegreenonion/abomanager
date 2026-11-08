import {useRef,useState,type InputHTMLAttributes,type ReactNode,type FormEvent} from 'react';
import {X} from 'lucide-react';
import type {ContractInput} from '../../../shared/contract-input';
import type {ContractExtraction,ImportField} from '../../../shared/contract-import';
import {Modal} from './Modal';
import {ImportFieldInfo} from './ImportFieldInfo';
import {changeFormValue,fieldNames,formPayload,initialFormValues,selectImportedValue,type ContractFormValues} from './form-model';
import {addMonths} from '../../../shared/calendar';

export function ContractFormDialog({initial={},editingId,extraction,onClose,onSaved}:{initial?:Partial<ContractInput>;editingId?:string;extraction?:ContractExtraction;onClose:()=>void;onSaved:(input:ContractInput)=>void}){
 const [values,setValues]=useState(()=>initialFormValues(initial,!!extraction));
 const [changed,setChanged]=useState<Set<ImportField>>(new Set()),[saving,setSaving]=useState(false),[error,setError]=useState(''),[confirmed,setConfirmed]=useState(false);
 const locked=useRef(false);
 const set=(key:keyof ContractFormValues,value:string,field:ImportField)=>{
  setValues(v=>{
   const preserveEnd=!!extraction&&!!v.end_date,next=changeFormValue(v,key,value,preserveEnd);
   if(!preserveEnd&&(key==='start_date'||key==='billing_interval')&&next.start_date&&extraction?.term_months?.length)next.end_date=extraction.term_months.length===1?addMonths(next.start_date,extraction.term_months[0]):'';
   return next;
  });
  setChanged(old=>{const next=new Set(old);next.add(field);if(key==='billing_interval'&&value==='yearly')next.add('renewal_rule');return next;});setConfirmed(false);
 };
 function field(field:ImportField,children:ReactNode,full=false,title=fieldNames[field]){
  return <div className={'contract-field '+(full?'full':'')} key={field}><label htmlFor={'contract-'+field}>{title}</label>{children}<ImportFieldInfo field={field} extraction={extraction} changed={changed.has(field)} onChoose={value=>{setValues(v=>selectImportedValue(v,field,value));setChanged(old=>new Set(old).add(field));setConfirmed(false);}}/></div>;
 }
 const input=(field:ImportField,key:keyof ContractFormValues,props:InputHTMLAttributes<HTMLInputElement>={})=><input id={'contract-'+field} name={key} value={values[key]} onChange={e=>set(key,e.target.value,field)} required {...props}/>;
 const select=(field:ImportField,key:keyof ContractFormValues,options:[string,string][],blank=false)=><select id={'contract-'+field} name={key} value={values[key]} required onChange={e=>set(key,e.target.value,field)}>{blank&&<option value="" disabled>Bitte auswählen …</option>}{options.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>;
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(locked.current)return;
  setError('');let payload:ContractInput;
  try{payload=formPayload(values);if(extraction&&!confirmed)throw new Error('Bitte bestätige, dass du die ausgelesenen Angaben geprüft hast.');}catch(e){setError(e instanceof Error?e.message:'Bitte prüfe die Vertragsdaten.');return;}
  locked.current=true;setSaving(true);
  try{
   const response=await fetch(editingId?'/api/contracts/'+editingId:'/api/contracts',{method:editingId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const body=await response.json();if(!response.ok)throw new Error([body.error||'Speichern fehlgeschlagen.',...(body.details??[])].join(' '));
   onSaved(payload);
  }catch(e){setError(e instanceof Error?e.message:'Speichern fehlgeschlagen. Deine Eingaben sind erhalten geblieben.');locked.current=false;setSaving(false);}
 }
 const title=editingId?'Vertrag bearbeiten':extraction?'Importierte Vertragsdaten prüfen':'Vertrag hinzufügen';
 return <Modal open label={title} busy={saving} onClose={onClose}><form onSubmit={save}>
  <div className="modal-title"><h2>{title}</h2><button type="button" aria-label="Schließen" disabled={saving} onClick={onClose}><X/></button></div>
  <p className="form-description">{extraction?'Prüfe und ergänze die Angaben. Erst „Vertrag speichern“ legt einen neuen Vertrag an.':'Erfasse Kosten und Bedingungen deines Vertrags.'}</p>
  {extraction&&<div className="import-review-summary"><strong>{extraction.document_kind==='invoice'?'Rechnung':extraction.document_kind==='contract'?'Vertrag':'Dokument'} · {extraction.page_count} {extraction.page_count===1?'Seite':'Seiten'}</strong><span>Erkennung lokal · Original-PDF wird nicht gespeichert</span>{extraction.warnings.length>0&&<ul>{extraction.warnings.map((warning,i)=><li key={i}>{warning}</li>)}</ul>}</div>}
  <fieldset disabled={saving} className="contract-fields"><div className="form-grid">
   {field('name',input('name','name',{maxLength:100,placeholder:'z. B. Spotify Premium',autoFocus:true}))}
   {field('provider',input('provider','provider',{maxLength:100,placeholder:'z. B. Spotify'}))}
   {field('price_cents',input('price_cents','price',{inputMode:'decimal',placeholder:'10,99'}),false,'Preis in Euro')}
   {field('billing_interval',select('billing_interval','billing_interval',[['monthly','Monatlich'],['quarterly','Vierteljährlich'],['yearly','Jährlich']],!!extraction))}
   {field('billing_day',<>{select('billing_day','billing_mode',[['start','Wie Vertragsbeginn'],['fixed','Fester Tag im Abrechnungsmonat']])}{values.billing_mode==='fixed'&&<input aria-label="Tag der Folgeabbuchungen" name="billing_day" type="number" min="1" max="31" step="1" required value={values.billing_day} onChange={e=>set('billing_day',e.target.value,'billing_day')}/>}<span className="field-help">Erste Zahlung bei Vertragsbeginn. Fehlende Monatstage werden auf das Monatsende gekürzt.</span></>,true)}
   {field('category',select('category','category',[...new Set(['Entertainment','Software','Cloud & Speicher','Mobilität','Gesundheit','Internet & Mobilfunk','Sonstiges',values.category])].filter(Boolean).map(c=>[c,c])),true)}
   {field('start_date',input('start_date','start_date',{type:'date',min:'1900-01-01',max:'2200-12-31'}))}
   {field('end_date',input('end_date','end_date',{type:'date',min:values.start_date||'1900-01-01',max:'2200-12-31'}))}
   <p className="field-help full">Das Enddatum ist die Laufzeitgrenze. Ohne Verlängerung fallen ab diesem Tag keine neuen Beiträge an.{extraction?' Vorbelegte Enddaten bleiben bei Änderungen an Beginn oder Abrechnung erhalten; bitte bei Bedarf korrigieren.':''}</p>
   {field('notice_rule',select('notice_rule','notice_rule',[['relative','Frist vor dem Vertragsende'],['month_day','Fester Tag im letzten Laufzeitmonat']],!!extraction),true)}
   {values.notice_rule==='relative'&&<>{field('notice_period',input('notice_period','notice_period',{type:'number',min:1,max:365,step:1}))}{field('notice_unit',select('notice_unit','notice_unit',[['days','Tage vor Ende'],['weeks','Wochen vor Ende'],['months','Monate vor Ende']],!!extraction))}</>}
   {values.notice_rule==='month_day'&&field('notice_day',<>{input('notice_day','notice_day',{type:'number',min:1,max:31,step:1})}<span className="field-help">Beispiel: Ende am 1. Dezember und Tag 10 ergibt Kündigung bis zum 10. November.</span></>,true)}
   {field('renewal_rule',select('renewal_rule','renewal_rule',[['monthly','Um einen Monat'],['yearly','Um ein Jahr'],['none','Keine Verlängerung']],!!extraction),true)}
   <div className="contract-field full"><label htmlFor="contract-reminders">Erinnerungen vor dem letzten Kündigungstag</label><input id="contract-reminders" name="reminder_days" value={values.reminder_days} onChange={e=>{setValues(v=>({...v,reminder_days:e.target.value}));setConfirmed(false);}} placeholder="30, 14, 7"/><span className="field-help">{extraction?'App-Vorgabe: ':''}Tage mit Komma trennen. Leer lassen deaktiviert die In-App-Erinnerungen.</span></div>
  </div>{extraction&&<label className="import-confirmation"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Ich habe die Angaben geprüft und fehlende Vertragsdaten ergänzt.</label>}</fieldset>
  {error&&<p className="form-error" role="alert">{error}</p>}
  <div className="modal-actions"><button type="button" disabled={saving} onClick={onClose}>Abbrechen</button><button className="primary" disabled={saving}>{saving?'Wird gespeichert …':editingId?'Änderung Speichern':'Vertrag speichern'}</button></div>
 </form></Modal>;
}

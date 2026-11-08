import {contractInputSchema,type ContractInput} from '../../../shared/contract-input';
import {firstContractEnd,renewalAfterBillingChange} from '../../../shared/calendar';
import type {ImportField} from '../../../shared/contract-import';

export type ContractFormValues=Record<'name'|'provider'|'price'|'billing_interval'|'billing_mode'|'billing_day'|'category'|'start_date'|'end_date'|'notice_rule'|'notice_period'|'notice_unit'|'notice_day'|'renewal_rule'|'reminder_days',string>;
export const fieldNames:Record<ImportField,string>={name:'Vertragsname',provider:'Anbieter',price_cents:'Preis',billing_interval:'Abrechnung',billing_day:'Abbuchungstag',category:'Kategorie',start_date:'Vertragsbeginn',end_date:'Erstes Vertragsende',notice_period:'Kündigungsfrist',notice_unit:'Einheit der Kündigungsfrist',notice_rule:'Kündigungsregel',notice_day:'Fester Kündigungstag',renewal_rule:'Automatische Verlängerung'};
export function initialFormValues(initial:Partial<ContractInput>={},imported=false):ContractFormValues{
 const unknown=imported?'':undefined;
 return {name:initial.name??'',provider:initial.provider??'',price:initial.price_cents===undefined?'':`${Math.floor(initial.price_cents/100)},${String(initial.price_cents%100).padStart(2,'0')}`,billing_interval:initial.billing_interval??unknown??'monthly',billing_mode:initial.billing_day?'fixed':'start',billing_day:String(initial.billing_day??1),category:initial.category??(imported?'Sonstiges':'Entertainment'),start_date:initial.start_date??'',end_date:initial.end_date??'',notice_rule:initial.notice_rule??unknown??'relative',notice_period:initial.notice_period===undefined?(unknown??'14'):String(initial.notice_period),notice_unit:initial.notice_unit??unknown??'days',notice_day:initial.notice_day===undefined||initial.notice_day===null?(unknown??'10'):String(initial.notice_day),renewal_rule:initial.renewal_rule??unknown??'monthly',reminder_days:(initial.reminder_days??[30,14,7]).join(', ')};
}
export function selectImportedValue(values:ContractFormValues,field:ImportField,value:string|number|null):ContractFormValues{
 const next={...values};
 if(field==='price_cents')next.price=value===null?'':`${Math.floor(Number(value)/100)},${String(Number(value)%100).padStart(2,'0')}`;
 else if(field==='billing_day'){next.billing_mode=value===null?'start':'fixed';next.billing_day=value===null?'1':String(value);}
 else next[field as keyof ContractFormValues]=value===null?'':String(value);
 return next;
}
export function changeFormValue(values:ContractFormValues,key:keyof ContractFormValues,value:string,preserveEnd=false):ContractFormValues{
 const next={...values,[key]:value};
 if(key==='billing_interval'){
  next.renewal_rule=renewalAfterBillingChange(value,values.renewal_rule as ContractInput['renewal_rule']);
  if(!preserveEnd)next.end_date=value&&values.start_date?firstContractEnd(values.start_date,value):'';
 }
 if(key==='start_date'&&!preserveEnd)next.end_date=value&&values.billing_interval?firstContractEnd(value,values.billing_interval):'';
 return next;
}
export function formPayload(v:ContractFormValues):ContractInput {
 const raw=v.price.trim().replace(',','.');
 if(!/^\d+(\.\d{1,2})?$/.test(raw))throw new Error('Bitte gib einen Preis mit maximal zwei Nachkommastellen ein.');
 const [euros,cents='']=raw.split('.');
 if(!v.notice_rule)throw new Error('Bitte wähle eine Kündigungsregel und ergänze die Vertragsbedingungen.');
 const reminders=v.reminder_days.trim();
 if(reminders&&!/^\d+(\s*,\s*\d+)*$/.test(reminders))throw new Error('Bitte Erinnerungstage als ganze Zahlen mit Komma trennen.');
 const candidate={name:v.name,provider:v.provider,price_cents:Number(euros)*100+Number(cents.padEnd(2,'0')),billing_interval:v.billing_interval,billing_day:v.billing_mode==='fixed'?Number(v.billing_day):null,category:v.category,start_date:v.start_date,end_date:v.end_date,notice_rule:v.notice_rule,notice_period:v.notice_rule==='month_day'?1:Number(v.notice_period),notice_unit:v.notice_rule==='month_day'?'days':v.notice_unit,notice_day:v.notice_rule==='month_day'?Number(v.notice_day):null,renewal_rule:v.renewal_rule,reminder_days:reminders?reminders.split(',').map(s=>Number(s.trim())):[]};
 const parsed=contractInputSchema.safeParse(candidate);
 if(!parsed.success){const issue=parsed.error.issues[0],key=String(issue.path[0]??'');const label=key==='reminder_days'?'Erinnerungstage':fieldNames[key as ImportField];throw new Error(label?`Bitte prüfe „${label}“: ${key==='price_cents'?'Der Preis muss zwischen 0,01 und 1.000.000,00 Euro liegen.':key==='notice_period'?'Eine ganze Zahl von 1 bis 365 ist erforderlich.':key==='reminder_days'?'Maximal 10 ganze Zahlen von 1 bis 365.':'Der Wert fehlt oder ist ungültig.'}`:issue.message);}
 return parsed.data;
}

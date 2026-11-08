import type {ContractExtraction,ImportField} from '../../../shared/contract-import';
import {money,date} from '../../lib/format';
import {fieldNames} from './form-model';
const labels={recognized:'Erkannt',suggested:'Vorschlag',missing:'Bitte ergänzen',ambiguous:'Mehrdeutig'};
function display(field:ImportField,value:string|number|null){
 if(value===null)return 'Wie Vertragsbeginn';
 if(field==='price_cents')return money(Number(value));
 if(field==='start_date'||field==='end_date')return date(String(value));
 const names:Record<string,string>={monthly:'Monatlich',quarterly:'Vierteljährlich',yearly:'Jährlich',none:'Keine Verlängerung',days:'Tage',weeks:'Wochen',months:'Monate',relative:'Frist vor Ende',month_day:'Fester Monatstag'};
 return names[String(value)]??String(value);
}
export function ImportFieldInfo({field,extraction,changed,onChoose}:{field:ImportField;extraction?:ContractExtraction;changed:boolean;onChoose:(value:string|number|null)=>void}){
 if(!extraction)return null;
 const info=extraction.fields[field]??{status:'suggested',candidates:[],note:'App-Vorgabe; bitte prüfen.'};
 return <span className="import-field-info"><span className={'import-status '+(changed?'changed':info.status)}>{changed?'Angepasst':labels[info.status]}</span>{info.note&&<span>{info.note}</span>}{info.candidates.length>1&&<select aria-label={`Erkannten Wert für ${fieldNames[field]} auswählen`} defaultValue="" onChange={e=>{if(e.target.value!=='')onChoose(info.candidates[Number(e.target.value)].value);}}><option value="" disabled>Erkannten Wert auswählen …</option>{info.candidates.map((c,i)=><option key={i} value={i}>{display(field,c.value)}</option>)}</select>}{info.candidates.some(c=>c.sources.length||c.note)&&<details><summary>Fundstelle und Hinweise</summary>{info.candidates.map((c,i)=><span key={i}>{c.note&&<span>{c.note}</span>}{c.sources.map((s,j)=><span className="import-evidence" key={j}>Seite {s.page}: „{s.text}“</span>)}</span>)}</details>}</span>;
}

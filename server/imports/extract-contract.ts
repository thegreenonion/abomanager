import type {ContractExtraction,FieldCandidate,FieldSource,ImportField,TextPage} from '../../shared/contract-import.ts';
import {addMonths} from '../../shared/calendar.ts';
import {addDays} from '../dates.ts';

const datePattern='(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[./]\\d{1,2}[./]\\d{4})';
const currencyPattern=/(?:EUR\s*([+-]?[\d][\d.,]*(?: \d[\d.,]*)*)|([+-]?[\d][\d.,]*(?: \d[\d.,]*)*)\s*(?:€|EUR\b))/gi;
const required:ImportField[]=['name','provider','price_cents','billing_interval','start_date','end_date','notice_period','notice_unit','notice_rule','renewal_rule'];
export function parseDocumentMoney(raw:string):number|null {
 let value=raw.trim();
 if(/\s/.test(value)){if(!/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?$/.test(value))return null;value=value.replace(/[ \u00a0\u202f]/g,'');}
 if(!/^\d[\d.,]*$/.test(value))return null;
 if(value.includes(',')&&value.includes('.')){
  const decimal=value.lastIndexOf(',')>value.lastIndexOf('.')?',':'.',group=decimal===','?'.':',';
  if(!new RegExp('^\\d{1,3}(?:\\'+group+'\\d{3})*\\'+decimal+'\\d{2}$').test(value))return null;
  value=value.split(group).join('').replace(decimal,'.');
 }else if(value.includes(',')){
  if(/^\d+,\d{1,2}$/.test(value))value=value.replace(',','.');
  else if(/^\d{1,3}(?:,\d{3})+$/.test(value))value=value.replaceAll(',','');else return null;
 }else if(value.includes('.')){
  if(/^\d+\.\d{1,2}$/.test(value)){}else if(/^\d{1,3}(?:\.\d{3})+$/.test(value))value=value.replaceAll('.','');else return null;
 }
 const [euros,fraction='']=value.split('.'),cents=Number(euros)*100+Number(fraction.padEnd(2,'0'));
 return Number.isSafeInteger(cents)&&cents>=1&&cents<=100000000?cents:null;
}
function parseDate(raw:string):string|null {
 const parts=raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
 const value=parts?`${parts[3]}-${parts[2].padStart(2,'0')}-${parts[1].padStart(2,'0')}`:raw;
 const stamp=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value&&value>='1900-01-01'&&value<='2200-12-31'?value:null;
}
function interval(text:string){return /viertelj.hrlich|quartalsweise|quartalsbeitrag|quartalspreis|pro quartal|\/\s*quartal|quarterly|per quarter/i.test(text)?'quarterly':/\bj.hrlich|jahresbeitrag|jahrespreis|pro jahr|\/\s*jahr|annually|annual\b|yearly|per year/i.test(text)?'yearly':/monatlich|monatsbeitrag|monatspreis|pro monat|\/\s*monat|monthly|per month/i.test(text)?'monthly':null;}
const label=(text:string,pattern:string)=>text.match(new RegExp(`^(?:${pattern})\\s*(?::|=|\\s[-–]\\s)\\s*(.{2,100})$`,'i'))?.[1]?.trim();

export function extractContract(pages:TextPage[]):ContractExtraction {
 const lines=pages.flatMap(p=>p.lines.map(text=>({page:p.page,text:text.replace(/[\u00a0\u202f]/g,' ').replace(/\s+/g,' ').trim()}))).filter(l=>l.text);
 // Join wrapped label/value pairs without combining independent labelled fields.
 const records=[...lines];
 for(let i=0;i<lines.length-1;i++)if(lines[i].page===lines[i+1].page&&/[:=]$/.test(lines[i].text)&&!/:/.test(lines[i+1].text))records.push({page:lines[i].page,text:lines[i].text+' '+lines[i+1].text});
 const content=lines.map(l=>l.text).join('\n');
 const result:ContractExtraction={document_kind:/\brechnung\b|\binvoice\b/i.test(content)?'invoice':/vertrag|contract|abonnement/i.test(content)?'contract':'unknown',page_count:pages.length,draft:{},fields:{},warnings:[]};
 const add=(field:ImportField,value:string|number|null,source:FieldSource,status:'recognized'|'suggested'='recognized',note?:string)=>{
  const item=result.fields[field]??{status,candidates:[]};
  const existing=item.candidates.find(c=>c.value===value);
  if(existing){if(existing.sources.length<3&&!existing.sources.some(s=>s.page===source.page&&s.text===source.text))existing.sources.push({...source,text:source.text.slice(0,500)});}else if(item.candidates.length<20)item.candidates.push({value,sources:[{...source,text:source.text.slice(0,500)}],note});
  item.status=item.candidates.length>1?'ambiguous':status==='suggested'&&item.status!=='recognized'?'suggested':item.status;
  result.fields[field]=item;
 };
 const warning=(message:string)=>{if(!result.warnings.includes(message))result.warnings.push(message);};
 const moneyLines:{source:FieldSource;values:number[];recurring:boolean;gross:boolean}[]=[];
 const durations:{months:number;source:FieldSource}[]=[];
 let hasComplexPrice=false;
 for(const source of records){
  const text=source.text;
  const provider=label(text,'Anbieter|Vertragspartner|Leistungserbringer|Rechnungssteller|Verkäufer|Provider|Supplier');
  if(provider)add('provider',provider,source);
  const name=label(text,'Vertragsname|Tarif(?:name)?|Produkt(?:name)?|Abonnement|Abo|Subscription(?: name)?|Plan');
  if(name&&!currencyPattern.test(name))add('name',name,source);currencyPattern.lastIndex=0;
  for(const [field,labels] of [['start_date','Vertragsbeginn|Vertragsstart|Beginn des Vertrags|Contract start|Start date'],['end_date','Erstes Vertragsende|Vertragsende|Ende der Mindestlaufzeit|Contract end|End date']] as const){
   const match=text.match(new RegExp(`^(?:${labels})\\s*:?\\s*(${datePattern})(?:\\s*(?:\\(.*?\\)|inklusive|einschließlich|exclusive|inclusive))?\\s*$`,'i'));
   if(match){const value=parseDate(match[1]);if(value){const inclusive=field==='end_date'&&/inklusive|einschließlich|inclusive/i.test(text);add(field,inclusive?addDays(value,1):value,source,'recognized',inclusive?'Letzter eingeschlossener Tag wurde in die Laufzeitgrenze am Folgetag umgerechnet.':undefined);}else warning('Ein ungültiges Datum wurde gefunden. Bitte Vertragsdaten manuell prüfen.');}
  }
  const range=text.match(new RegExp(`(?:Vertragslaufzeit|Vertragszeitraum|Contract period)\\s*:?\\s*(?:vom\\s+)?(${datePattern})\\s*(?:bis(?:\\s+zum)?|[-–]|to)\\s*(${datePattern})`,'i'));
  if(range){const start=parseDate(range[1]),end=parseDate(range[2]);if(start)add('start_date',start,source);if(end)add('end_date',/einschließlich|inklusive|inclusive/i.test(text)?addDays(end,1):end,source);}
  const duration=text.match(/(?:Mindest(?:vertrags)?laufzeit|Vertragslaufzeit|Initial term|Minimum term)\s*:?\s*(\d+)\s*(Monat(?:e|en)?|Jahr(?:e|en)?|months?|years?)/i);
  if(duration){const months=Number(duration[1])*(/jahr|year/i.test(duration[2])?12:1);if(months>0&&months<=3600)durations.push({months,source});}
  if(/einmalig|einrichtungsgeb.hr|aktivierungsgeb.hr|rabatt|gutschrift|discount|one.off|setup fee|staffel|danach|ab dem \d/i.test(text)){hasComplexPrice=true;warning('Einmalgebühren, Rabatte oder Preisänderungen erkannt. Bitte den dauerhaft wiederkehrenden Beitrag prüfen.');}
  const values=[...text.matchAll(currencyPattern)].map(m=>parseDocumentMoney(m[1]??m[2])).filter((v):v is number=>v!==null);
  const net=/\bnetto\b|excluding (?:vat|tax)|\bnet\b/i.test(text),gross=/brutto|inkl\.?\s*(?:mwst|ust)|including (?:vat|tax)|\bgross\b/i.test(text);
  const recurring=interval(text);
  if(values.length){moneyLines.push({source,values,recurring:!!recurring,gross});
   if(!net&&values.length===1&&/^(?:Preis|Beitrag|Grundpreis|Grundgebühr|Abopreis|Abonnementpreis|Subscription price|Recurring charge)(?:\s*\(brutto\)|\s+brutto)?\s*[:=]/i.test(text))add('price_cents',values[0],source,gross?'recognized':'suggested',gross?undefined:'Bitte den wiederkehrenden Bruttopreis bestätigen.');
   if(recurring&&!net&&!/einmalig|rabatt|gutschrift|one.off|discount|setup fee/i.test(text)){
    add('billing_interval',recurring,source);
    if(values.length===1)add('price_cents',values[0],source,gross?'recognized':'suggested',gross?undefined:'Bitte bestätigen, dass dies der wiederkehrende Bruttopreis ist.');
    else warning('Mehrere Geldbeträge in einer Beitragszeile erkannt. Der wiederkehrende Bruttopreis muss ausgewählt oder ergänzt werden.');
   }
  }
  if(recurring&&/Abrechnung|Zahlungsweise|Zahlungsintervall|Abrechnungsintervall|Billing|Payment frequency/i.test(text))add('billing_interval',recurring,source);
  const notice=text.match(/(?:Kündigungsfrist|Notice period)\s*:?\s*(\d+)\s*(Tage?n?|Wochen?|Monate?n?|days?|weeks?|months?)(?:\s+(?:vor|before)\b)?/i)
   ??text.match(/(?:kündigbar|kündigen|Kündigung)\b.{0,40}?\b(\d+)\s*(Tage?n?|Wochen?|Monate?n?)\s*(?:zum|vor)/i);
  if(notice){const amount=Number(notice[1]),unit=/monat|month/i.test(notice[2])?'months':/woche|week/i.test(notice[2])?'weeks':'days';if(amount>=1&&amount<=365){add('notice_period',amount,source);add('notice_unit',unit,source);if(/zum (?:Monats|Quartals|Jahres)ende/i.test(text))warning('Die Kündigung ist zusätzlich an ein Kalenderperiodenende gebunden. Bitte Kündigungsregel und Laufzeitende manuell abstimmen.');else add('notice_rule','relative',source);}}
  const fixed=text.match(/(?:Kündigung|kündigbar|kündigen)\b.{0,45}?bis\s+(?:spätestens\s+)?(?:zum\s+)?(\d{1,2})\.\s*(?:(?:des|im)\s+)?(?:letzten\s+(?:Laufzeit)?monats|Vormonats|Monats)/i);
  if(fixed){const day=Number(fixed[1]);if(day>=1&&day<=31){add('notice_rule','month_day',source);add('notice_day',day,source);}}
  if(/keine automatische verlängerung|ohne (?:automatische )?verlängerung|verlängert sich nicht|no automatic renewal/i.test(text))add('renewal_rule','none',source);
  else {
   const renewal=text.match(/(?:verlänger\w*|renew\w*).{0,45}?(?:um\s+|by\s+|jeweils\s+)?\b(ein(?:en)?|1|12)\s*(Monat|Jahr|month|year)/i);
   if(renewal&&!(renewal[1]==='12'&&/jahr|year/i.test(renewal[2]))){const yearly=/jahr|year/i.test(renewal[2])||renewal[1]==='12';add('renewal_rule',yearly?'yearly':'monthly',source);}
   else if(/verlänger|renewal/i.test(text)&&/quartal|\d+\s*monat|\d+\s*jahr/i.test(text))warning('Die Verlängerungsregel ist im aktuellen Vertragsmodell nicht darstellbar. Bitte manuell prüfen.');
  }
  const billingDay=text.match(/(?:Abbuchung|Lastschrift|Einzug|Debit).{0,35}?(?:am|zum|on)\s+(\d{1,2})\.?(?:\s+(?:des|jedes|of)|\s*$)/i);
  if(billingDay){const day=Number(billingDay[1]);if(day>=1&&day<=31)add('billing_day',day,source);}
 }
 if(!result.fields.provider){const company=lines.slice(0,8).filter((l,i)=>/\b(?:GmbH|AG|SE|Ltd\.?|Inc\.?)\b/.test(l.text)&&!lines.slice(Math.max(0,i-3),i+1).some(p=>/^(?:Kunde|Rechnungsempfänger|Bill to)\b/i.test(p.text))&&l.text.length<=100);for(const source of company)add('provider',source.text,source,'suggested','Firmenname aus dem Dokumentkopf; bitte Anbieter bestätigen.');}
 if(!result.fields.price_cents){
  const totals=moneyLines.filter(l=>l.values.length===1&&l.gross&&/Gesamtbetrag|Rechnungsbetrag|Total|Bruttobetrag/i.test(l.source.text));
  if(!hasComplexPrice&&totals.length===1)add('price_cents',totals[0].values[0],totals[0].source,'suggested','Rechnungsbetrag ist nicht zwingend der wiederkehrende Beitrag. Bitte bestätigen.');
  else {const candidates=moneyLines.filter(l=>l.recurring&&!/\bnetto\b|rabatt|einmalig/i.test(l.source.text));for(const l of candidates)for(const value of l.values)add('price_cents',value,l.source,'suggested');}
 }
 const single=(field:ImportField)=>{const item=result.fields[field];return item&&item.candidates.length===1?item.candidates[0]:null;};
 result.term_months=[...new Set(durations.map(d=>d.months))];
 if(!result.fields.end_date){
  const start=single('start_date'),billing=single('billing_interval');
  if(start){
   const unique=[...new Set(durations.map(d=>d.months))];
   if(unique.length){for(const months of unique){const d=durations.find(d=>d.months===months)!;add('end_date',addMonths(String(start.value),months),d.source,'suggested','Aus Vertragsbeginn und ausdrücklich genannter Mindestlaufzeit abgeleitet.');}}
   else if(billing){add('end_date',addMonths(String(start.value),billing.value==='yearly'?12:billing.value==='quarterly'?3:1),start.sources[0],'suggested','Nur aus Beginn und Abrechnung abgeleitet; bitte Mindestlaufzeit prüfen.');}
  }else if(durations.length)warning(`Mindestlaufzeit erkannt: ${result.term_months.join(' oder ')} Monate. Kein eindeutiger Vertragsbeginn gefunden; bitte Beginn und Ende ergänzen.`);
 }
 if(!result.fields.renewal_rule&&single('billing_interval')?.value==='yearly')add('renewal_rule','yearly',single('billing_interval')!.sources[0],'suggested','App-Vorschlag für jährliche Abrechnung, keine erkannte Vertragsklausel.');
 for(const field of required)if(!result.fields[field])result.fields[field]={status:'missing',candidates:[]};
 for(const [field,item] of Object.entries(result.fields)){
  if(item.status!=='ambiguous'&&item.candidates.length===1)(result.draft as Record<string,unknown>)[field]=item.candidates[0].value;
 }
 result.draft.category='Sonstiges';result.fields.category={status:'suggested',candidates:[{value:'Sonstiges',sources:[],note:'App-Vorgabe; bei Bedarf ändern.'}]};
 if(result.document_kind==='invoice')warning('Rechnungsdatum und Leistungszeitraum werden nicht als Vertragsbeginn übernommen. Kündigungsbedingungen fehlen auf Rechnungen häufig.');
 if(/\b(?:USD|GBP|CHF)\b|\$/i.test(content))warning('Weitere Währungen erkannt. Unterstützt werden ausschließlich bestätigte EUR-Vertragspreise.');
 if(/mehrere verträge|Sammelrechnung|multiple contracts/i.test(content))warning('Das Dokument enthält möglicherweise mehrere Verträge. Pro Import kann nur ein Vertrag angelegt werden.');
 return result;
}

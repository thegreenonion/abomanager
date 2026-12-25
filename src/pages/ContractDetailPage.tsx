import {ChartTooltip} from '../components/charts/ChartTooltip';
import {useEffect,useState} from 'react';
import {ArrowLeft,Pencil,Wallet,ChartPie,Receipt,CalendarDays,RefreshCw} from 'lucide-react';
import {Line,LineChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import type {Contract} from '../types/contracts';
import type {ContractDetail} from '../types/contract-detail';
import {money,date,month,days} from '../lib/format';


export default function ContractDetailPage({id,version,onEdit,onCancelled,backToArchive=false}:{id:string;version:number;onEdit:(contract:Contract)=>void;onCancelled?:()=>void;backToArchive?:boolean}){
 const [cancelling,setCancelling]=useState(false),[cancelError,setCancelError]=useState('');
 async function cancel(){setCancelling(true);setCancelError('');try{const response=await fetch(`/api/contracts/${id}/cancel`,{method:'POST'});const body=await response.json();if(!response.ok)throw new Error(body.error||'Die Kündigung konnte nicht gespeichert werden.');setAttempt(value=>value+1);onCancelled?.();}catch(error){setCancelError(error instanceof Error?error.message:'Die Kündigung konnte nicht gespeichert werden.');}finally{setCancelling(false);}}
 const [data,setData]=useState<ContractDetail|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');
  async function load(){try{
   const response=await fetch(`/api/contracts/${id}`,{signal:controller.signal});
   const body=await response.json();if(!response.ok)throw new Error(body.error||'Vertragsdetails konnten nicht geladen werden.');setData(body);
  }catch(error){if(!controller.signal.aborted)setError(error instanceof Error?error.message:'Vertragsdetails konnten nicht geladen werden.');}finally{if(!controller.signal.aborted)setLoading(false);}}
  void load();return ()=>controller.abort();
 },[id,version,attempt]);
 if(loading)return <p className="empty" role="status">Vertragsdetails werden geladen …</p>;
 if(error||!data)return <><a className="back-link" href={backToArchive?"#archive":"#dashboard"}><ArrowLeft size={16}/>{backToArchive?"Zum Archiv":"Zum Dashboard"}</a><div className="error" role="alert"><p>{error||'Vertrag nicht verfügbar.'}</p><button onClick={()=>setAttempt(value=>value+1)}><RefreshCw size={16}/>Erneut versuchen</button></div></>;
 const {contract:c,statistics:s,today}=data;
 const percent=s.annual_share_percent===null?null:new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(s.annual_share_percent)+' %';
 const remaining=days(c.cancellation_deadline,today);
 const interval=c.billing_interval==='yearly'?'pro Jahr':c.billing_interval==='quarterly'?'pro Quartal':'pro Monat';
 const effectiveEnd=c.cancellation_effective_date??c.end_date;
 const inactive=c.status==='archived'||((c.status==='cancelled'||c.renewal_rule==='none')&&effectiveEnd<=today);
 const status=c.status==='archived'?'Inaktiv':c.status==='cancelled'?'Gekündigt':c.start_date>today?'Geplant':c.renewal_rule==='none'&&c.end_date<=today?'Beendet':'Aktiv';
 return <div className="contract-detail">
  <a className="back-link" href={backToArchive?"#archive":"#dashboard"}><ArrowLeft size={16}/>{backToArchive?"Zum Archiv":"Zum Dashboard"}</a>
  <div className="page-heading"><div><h1>{c.name}</h1><div className="detail-meta"><span>{c.provider}</span><span className="category">{c.category}</span><span className={status==='Aktiv'?'active-badge':'planned-badge'}>{status}</span></div></div><div className="contract-actions"><button className="primary" onClick={()=>onEdit(c)}><Pencil size={16}/>Vertrag bearbeiten</button>{c.status==='active'&&(c.renewal_rule!=='none'||c.end_date>today)&&<button className="cancel-contract" disabled={cancelling} onClick={()=>void cancel()}>{cancelling?'Kündigung wird gespeichert …':'Vertrag kündigen'}</button>}</div></div>
  {cancelError&&<p className="form-error" role="alert">{cancelError}</p>}
  {(inactive||c.cancellation_effective_date)&&<div className="cancellation-confirmation" role="status">{inactive?`Vertrag seit ${date(effectiveEnd)} inaktiv. Es werden keine weiteren Beiträge gebucht.`:`Gekündigt zum ${date(effectiveEnd)}. Bis dahin bleibt der Vertrag aktiv und wird in den Kosten berücksichtigt.`}</div>}
  <section className="stats" aria-label="Vertragskennzahlen">
   <article className="stat featured"><div className="stat-label">Abrechnungsbetrag<span className="icon-box"><Wallet size={18}/></span></div><div className="stat-value">{money(c.price_cents)}</div><div className="stat-foot"><span className={'billing-badge billing-'+c.billing_interval}>{interval}</span></div></article>
   <article className="stat"><div className="stat-label">Anteil an jährlichen Gesamtkosten<span className="icon-box"><ChartPie size={18}/></span></div><div className="stat-value">{percent??'—'}</div><div className="stat-foot">{percent?'Anteil am aktuell aktiven Vertragsbestand':'Nicht im aktuell aktiven Vertragsbestand'}</div></article>
   <article className="stat"><div className="stat-label">Bisher insgesamt bezahlt<span className="icon-box"><Receipt size={18}/></span></div><div className="stat-value">{s.paid_count?money(s.paid_total_cents):'—'}</div><div className="stat-foot">{s.paid_count?`${s.paid_count} erfasste ${s.paid_count===1?'Zahlung':'Zahlungen'}`:'Noch keine bezahlten Buchungen erfasst'}</div></article>
   <article className="stat"><div className="stat-label">Jährliche Vergleichskosten<span className="icon-box"><CalendarDays size={18}/></span></div><div className="stat-value">{money(s.annual_cost_cents)}</div><div className="stat-foot">{money(s.monthly_cost_cents)} pro Monat umgerechnet</div></article>
  </section>
  <div className="detail-grid">
   <section className="dashboard-panel"><div className="section-title"><h2>Vertragsbedingungen</h2></div><dl className="detail-values">
    <div><dt>Vertragsbeginn</dt><dd>{date(c.start_date)}</dd></div><div><dt>Erstes Vertragsende</dt><dd>{date(c.initial_end_date??c.end_date)}</dd></div>
    <div><dt>Ende der aktuellen Laufzeit</dt><dd>{date(c.current_end_date)}</dd></div><div><dt>Nächstmögliches Kündigungsende</dt><dd>{date(c.cancellation_end_date)}{c.renewal_committed&&<small>Verlängerung bereits durch verstrichene Frist gebunden</small>}</dd></div><div className={remaining>=0&&remaining<=7?'detail-critical':''}><dt>Letzter Kündigungstag</dt><dd>{date(c.cancellation_deadline)}<small>{remaining<0?'Frist verstrichen':remaining===0?'Heute':`In ${remaining} Tagen`}</small></dd></div>
    <div><dt>Kündigungsfrist</dt><dd>{c.notice_rule==='month_day'?`Bis zum ${c.notice_day}. im letzten Laufzeitmonat`:`${c.notice_period} ${c.notice_unit==='months'?'Monat(e)':c.notice_unit==='weeks'?'Woche(n)':'Tag(e)'} vor Vertragsende`}</dd></div><div><dt>Automatische Verlängerung</dt><dd>{c.renewal_rule==='none'?'Keine':c.renewal_rule==='yearly'?'Um ein Jahr':'Um einen Monat'}</dd></div>
    <div><dt>Nächste offene Zahlung</dt><dd>{c.next_payment?date(c.next_payment):'Keine weitere'}{c.next_payment&&<small>{money(c.next_payment_amount_cents??c.price_cents)}</small>}</dd></div><div><dt>Abbuchungstag</dt><dd>{c.billing_day?c.billing_day+'. des Abrechnungsmonats':'Wie Vertragsbeginn'}<small>Erste Zahlung immer bei Vertragsbeginn</small></dd></div><div><dt>Erinnerungen vor Kündigungsfrist</dt><dd>{c.reminder_days.length?c.reminder_days.join(', ')+' Tage vorher':'Deaktiviert'}</dd></div>
   </dl></section>
   <section className="dashboard-panel"><div className="section-title"><div><h2>Zahlungsverlauf</h2><p>Letzte 12 Monate · nach gespeichertem Zahlungsdatum</p></div></div>
    {!data.history.some(point=>point.amount_cents>0)?<div className="empty"><Receipt size={25}/><p>Keine bezahlten Buchungen in den letzten 12 Monaten vorhanden.</p></div>:<div className="detail-payment-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.history} margin={{top:12,right:15,left:0,bottom:10}} accessibilityLayer><CartesianGrid stroke="#2b2c32" vertical={false}/><XAxis dataKey="month" tickFormatter={month} tick={{fill:'#a19eac',fontSize:10}} tickLine={false} minTickGap={20}/><YAxis width={65} tickFormatter={value=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(Number(value)/100)} tick={{fill:'#a19eac',fontSize:10}} axisLine={false} tickLine={false}/><Tooltip cursor={{stroke:'#bda0ef',strokeOpacity:0.3,strokeDasharray:'4 4'}} isAnimationActive={false} content={tooltip=><ChartTooltip {...tooltip} formatLabel={month} labels={{amount_cents:'Bezahlt'}}/>}/><Line type="linear" dataKey="amount_cents" stroke="#b6a0ee" strokeWidth={2} dot={{r:3,fill:"#b6a0ee",stroke:"#18191c",strokeWidth:2}} activeDot={{r:5}} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>}
    <p className="panel-note">Fällige Beiträge werden automatisch als Zahlungen gespeichert. Angezeigt wird das gespeicherte Zahlungsdatum; es erfolgt kein Bankabgleich.</p>
   </section>
   <section className="dashboard-panel"><div className="section-title"><h2>Weitere Kennzahlen</h2></div><dl className="detail-values">
    <div><dt>Durchschnitt je erfasster Zahlung</dt><dd>{s.average_payment_cents===null?'Noch keine Zahlungen':money(s.average_payment_cents)}</dd></div>
    <div><dt>Bisherige Laufzeit (volle Tage)</dt><dd>{s.active_days} Tage{c.start_date>today&&<small>Vertrag beginnt in {days(c.start_date,today)} Tagen</small>}</dd></div>
    <div><dt>Rang nach jährlichen Vergleichskosten</dt><dd>{s.annual_rank===null?'Nicht im aktiven Bestand':`Platz ${s.annual_rank}`}</dd></div>
    <div><dt>Erfasste offene, fällige Zahlungen</dt><dd>{money(s.open_due_cents)}<small>{s.open_due_count} unbezahlte Buchungen</small></dd></div>
   </dl></section>
   <section className="dashboard-panel"><div className="section-title"><div><h2>Einzelne Zahlungen</h2><p>{data.payments.length>10?'Die zehn neuesten bezahlten Buchungen':'Alle erfassten bezahlten Buchungen'}</p></div></div>{data.payments.length?<div className="table-wrap"><table><thead><tr><th>ZAHLUNGSDATUM</th><th>BETRAG</th></tr></thead><tbody>{data.payments.slice(0,10).map(payment=><tr key={payment.id}><td>{date(payment.paid_date)}</td><td>{money(payment.amount_cents)}</td></tr>)}</tbody></table></div>:<p className="empty">Keine bezahlten Buchungen vorhanden.</p>}</section>
  </div>
 </div>;
}

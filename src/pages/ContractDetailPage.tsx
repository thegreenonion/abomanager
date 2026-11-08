import {useEffect,useState} from 'react';
import {ArrowLeft,Pencil,Wallet,ChartPie,Receipt,CalendarDays,RefreshCw} from 'lucide-react';
import {Line,LineChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import type {Contract} from '../types/contracts';
import type {ContractDetail} from '../types/contract-detail';
import {money,date,month,days} from '../lib/format';
import {tooltipStyle} from '../components/charts/theme';

export default function ContractDetailPage({id,version,onEdit}:{id:string;version:number;onEdit:(contract:Contract)=>void}){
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
 if(error||!data)return <><a className="back-link" href="#dashboard"><ArrowLeft size={16}/>Zum Dashboard</a><div className="error" role="alert"><p>{error||'Vertrag nicht verfügbar.'}</p><button onClick={()=>setAttempt(value=>value+1)}><RefreshCw size={16}/>Erneut versuchen</button></div></>;
 const {contract:c,statistics:s,today}=data;
 const percent=s.annual_share_percent===null?null:new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(s.annual_share_percent)+' %';
 const remaining=days(c.cancellation_deadline,today);
 const interval=c.billing_interval==='yearly'?'pro Jahr':c.billing_interval==='quarterly'?'pro Quartal':'pro Monat';
 const status=c.status==='archived'?'Archiviert':c.status==='cancelled'?'Gekündigt':c.start_date>today?'Geplant':c.renewal_rule==='none'&&c.end_date<=today?'Beendet':'Aktiv';
 return <div className="contract-detail">
  <a className="back-link" href="#dashboard"><ArrowLeft size={16}/>Zum Dashboard</a>
  <div className="page-heading"><div><h1>{c.name}</h1><div className="detail-meta"><span>{c.provider}</span><span className="category">{c.category}</span><span className={status==='Aktiv'?'active-badge':'planned-badge'}>{status}</span></div></div><button className="primary" onClick={()=>onEdit(c)}><Pencil size={16}/>Vertrag bearbeiten</button></div>
  <section className="stats" aria-label="Vertragskennzahlen">
   <article className="stat featured"><div className="stat-label">Abrechnungsbetrag<span className="icon-box"><Wallet size={18}/></span></div><div className="stat-value">{money(c.price_cents)}</div><div className="stat-foot"><span className={'billing-badge billing-'+c.billing_interval}>{interval}</span></div></article>
   <article className="stat"><div className="stat-label">Anteil an jährlichen Gesamtkosten<span className="icon-box"><ChartPie size={18}/></span></div><div className="stat-value">{percent??'—'}</div><div className="stat-foot">{percent?'Anteil am aktuell aktiven Vertragsbestand':'Nicht im aktuell aktiven Vertragsbestand'}</div></article>
   <article className="stat"><div className="stat-label">Bisher insgesamt bezahlt<span className="icon-box"><Receipt size={18}/></span></div><div className="stat-value">{money(s.paid_total_cents)}</div><div className="stat-foot">{s.paid_count} erfasste {s.paid_count===1?'Zahlung':'Zahlungen'}</div></article>
   <article className="stat"><div className="stat-label">Jährliche Vergleichskosten<span className="icon-box"><CalendarDays size={18}/></span></div><div className="stat-value">{money(s.annual_cost_cents)}</div><div className="stat-foot">{money(s.monthly_cost_cents)} pro Monat umgerechnet</div></article>
  </section>
  {data.payments.some(payment=>payment.is_example)&&<p className="panel-note">Diese Auswertung enthält ausdrücklich gekennzeichnete Beispielzahlungen.</p>}<div className="detail-grid">
   <section className="dashboard-panel"><div className="section-title"><h2>Vertragsbedingungen</h2></div><dl className="detail-values">
    <div><dt>Vertragsbeginn</dt><dd>{date(c.start_date)}</dd></div><div><dt>Erstes Vertragsende</dt><dd>{date(c.end_date)}</dd></div>
    <div><dt>Ende der aktuellen Laufzeit</dt><dd>{date(c.current_end_date)}</dd></div><div><dt>Nächstmögliches Kündigungsende</dt><dd>{date(c.cancellation_end_date)}{c.renewal_committed&&<small>Verlängerung bereits durch verstrichene Frist gebunden</small>}</dd></div><div className={remaining>=0&&remaining<=7?'detail-critical':''}><dt>Letzter Kündigungstag</dt><dd>{date(c.cancellation_deadline)}<small>{remaining<0?'Frist verstrichen':remaining===0?'Heute':`In ${remaining} Tagen`}</small></dd></div>
    <div><dt>Kündigungsfrist</dt><dd>{c.notice_rule==='month_day'?`Bis zum ${c.notice_day}. im letzten Laufzeitmonat`:`${c.notice_period} ${c.notice_unit==='months'?'Monat(e)':c.notice_unit==='weeks'?'Woche(n)':'Tag(e)'} vor Vertragsende`}</dd></div><div><dt>Automatische Verlängerung</dt><dd>{c.renewal_rule==='none'?'Keine':c.renewal_rule==='yearly'?'Um ein Jahr':'Um einen Monat'}</dd></div>
    <div><dt>Nächste offene Zahlung</dt><dd>{c.next_payment?date(c.next_payment):'Keine weitere'}{c.next_payment&&<small>{money(c.next_payment_amount_cents??c.price_cents)}</small>}</dd></div><div><dt>Abbuchungstag</dt><dd>{c.billing_day?c.billing_day+'. des Abrechnungsmonats':'Wie Vertragsbeginn'}<small>Erste Zahlung immer bei Vertragsbeginn</small></dd></div><div><dt>Erinnerungen vor Kündigungsfrist</dt><dd>{c.reminder_days.length?c.reminder_days.join(', ')+' Tage vorher':'Deaktiviert'}</dd></div>
   </dl></section>
   <section className="dashboard-panel"><div className="section-title"><div><h2>Vergangene Zahlungen</h2><p>Letzte 12 Monate · nach tatsächlichem Zahlungsdatum</p></div></div>
    {data.payments.length===0?<div className="empty"><Receipt size={25}/><p>Noch keine bezahlten Buchungen in der Zahlungstabelle.</p></div>:<div className="detail-payment-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.history} margin={{top:12,right:15,left:0,bottom:10}} accessibilityLayer><CartesianGrid stroke="#2b2c32" vertical={false}/><XAxis dataKey="month" tickFormatter={month} tick={{fill:'#a19eac',fontSize:10}} tickLine={false} minTickGap={20}/><YAxis width={65} tickFormatter={value=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(Number(value)/100)} tick={{fill:'#a19eac',fontSize:10}} axisLine={false} tickLine={false}/><Tooltip contentStyle={tooltipStyle} itemStyle={{color:'#eeeaf5'}} labelFormatter={value=>month(String(value))} formatter={value=>[money(Number(value)),'Bezahlt']}/><Line type="linear" dataKey="amount_cents" stroke="#b6a0ee" strokeWidth={2} dot={{r:3,fill:"#b6a0ee",stroke:"#18191c",strokeWidth:2}} activeDot={{r:5}} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>}
    <p className="panel-note">Gezählt werden ausschließlich erfasste Zahlungen mit Zahlungsdatum bis heute. Berechnete Fälligkeiten werden nicht als Zahlungen ausgegeben.</p>
   </section>
   <section className="dashboard-panel"><div className="section-title"><h2>Weitere Kennzahlen</h2></div><dl className="detail-values">
    <div><dt>Durchschnitt je erfasster Zahlung</dt><dd>{s.average_payment_cents===null?'Noch keine Zahlungen':money(s.average_payment_cents)}</dd></div>
    <div><dt>Bisherige Laufzeit (volle Tage)</dt><dd>{s.active_days} Tage{c.start_date>today&&<small>Vertrag beginnt in {days(c.start_date,today)} Tagen</small>}</dd></div>
    <div><dt>Rang nach jährlichen Vergleichskosten</dt><dd>{s.annual_rank===null?'Nicht im aktiven Bestand':`Platz ${s.annual_rank}`}</dd></div>
    <div><dt>Erfasste offene, fällige Zahlungen</dt><dd>{money(s.open_due_cents)}<small>{s.open_due_count} unbezahlte Buchungen</small></dd></div>
   </dl></section>
   <section className="dashboard-panel"><div className="section-title"><div><h2>Zahlungsbuchungen</h2><p>{data.payments.length>10?'Die zehn neuesten bezahlten Buchungen':'Alle erfassten bezahlten Buchungen'}</p></div></div>{data.payments.length?<div className="table-wrap"><table><thead><tr><th>BEZAHLT AM</th><th>FÄLLIG AM</th><th>BETRAG</th></tr></thead><tbody>{data.payments.slice(0,10).map(payment=><tr key={payment.id}><td>{date(payment.paid_date)}{payment.is_example&&<small>Beispieldaten</small>}</td><td>{date(payment.due_date)}</td><td>{money(payment.amount_cents)}</td></tr>)}</tbody></table></div>:<p className="empty">Keine bezahlten Buchungen vorhanden.</p>}</section>
  </div>
 </div>;
}

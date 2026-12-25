import {ChartTooltip} from '../components/charts/ChartTooltip';
import {useState} from 'react';
import {CalendarDays,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import {Bar,ComposedChart,CartesianGrid,Line,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import type {ContractPanelProps} from '../types/contracts';
import {date,money,month} from '../lib/format';

import './payments.css';

import type {PaymentEvent} from '../types/payments';
import {usePaymentOverview} from '../lib/usePaymentOverview';
const interval={monthly:'Monatlich',quarterly:'Vierteljährlich',yearly:'Jährlich'};
const kind={forecast:'Prognose',paid:'Als bezahlt erfasst'};
export default function PaymentsPage({contracts,loading,onOpen}:ContractPanelProps){
 const {data,error,pending,retry}=usePaymentOverview(contracts,loading);
 const [offset,setOffset]=useState(0),[selected,setSelected]=useState<string|null>(null);
 if(error)return <div className="error" role="alert"><p>{error}</p><button onClick={retry}><RefreshCw size={16}/>Erneut versuchen</button></div>;
 if(pending||!data)return <p className="empty" role="status">Zahlungsübersicht wird geladen …</p>;
 const current=data.months[offset];
 if(!current)return <p className="empty">Keine Prognosedaten verfügbar. Sobald Verträge mit Zahlungsterminen vorliegen, erscheint hier die Zahlungsübersicht.</p>;
 const first=current.month;
 const hasProjection=data.months.some(point=>point.amount_cents>0||point.monthly_cents>0);
 const hasBasis=contracts.length>0||data.events.length>0;
 const count=new Date(Date.UTC(Number(first.slice(0,4)),Number(first.slice(5,7)),0)).getUTCDate();
 const blanks=(new Date(first+'T12:00:00Z').getUTCDay()+6)%7;
 const events=data.events.filter(e=>e.day.slice(0,7)===first.slice(0,7));
 const shown=selected?events.filter(e=>e.day===selected):events;
 const outstanding=events.filter(e=>e.kind!=='paid');
 const changeMonth=(value:number)=>{setOffset(value);setSelected(null);};
 const openPayment=(e:PaymentEvent)=>{location.hash='contracts/'+e.contract_id;};
 return <div className="payments-page">
  {data.warnings.length>0&&<div className="payment-warning" role="status">{data.warnings.map((warning,i)=><p key={i}>{warning}</p>)}</div>}
  {data.overdue.length>0&&<section className="dashboard-panel payment-overdue"><div className="section-title"><div><h2>Offene, überfällige Beträge</h2><p>Separat von kommenden Abbuchungen · auch aus gekündigten Verträgen</p></div><strong>{money(data.overdue_cents)}</strong></div><ul className="summary-list">{data.overdue.map(e=><li key={e.id}><div><button className="contract-title" onClick={()=>openPayment(e)}>{e.name}</button><small>Fällig am {date(e.day)}{e.kind==='forecast'?' · berechneter Restbetrag':''}</small></div><strong>{money(e.amount_cents)}</strong></li>)}</ul></section>}
  <div className="payment-summary">
   <article><span>Noch fällig · {month(first)}</span><strong>{hasBasis?money(current.amount_cents):'—'}</strong><small>{hasBasis?`${outstanding.length} erwartete Zahlungen${offset===0?' ab heute':''}`:'Noch keine Verträge oder Zahlungsbuchungen vorhanden'}</small></article>
   <article><span>Rechnerische Monatskosten</span><strong>{hasBasis?money(current.monthly_cents):'—'}</strong><small>{hasBasis?'Beiträge auf einen Monat umgerechnet':'Keine Vertragsdaten als Berechnungsgrundlage'}</small></article>
   <article><span>Nächste offene Zahlung</span><strong>{data.upcoming[0]?money(data.upcoming[0]!.amount_cents):'–'}</strong><small>{(()=>{const e=data.upcoming[0];return e?`${e.name} · ${date(e.day)}`:'Keine anstehende offene Zahlung';})()}</small></article>
  </div>
  <div className="payment-calendar-layout">
   <section className="dashboard-panel payment-calendar" aria-label="Zahlungskalender">
    <div className="section-title"><h2><CalendarDays size={18}/> Zahlungskalender</h2><div className="calendar-controls"><button aria-label="Vorheriger Monat" disabled={offset===0} onClick={()=>changeMonth(offset-1)}><ChevronLeft size={18}/></button><span aria-live="polite">{new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(first+'T12:00:00'))}</span><button aria-label="Nächster Monat" disabled={offset===11} onClick={()=>changeMonth(offset+1)}><ChevronRight size={18}/></button></div></div>
    <div key={first} className="calendar-grid motion-panel">
     {['Mo','Di','Mi','Do','Fr','Sa','So'].map(d=><span className="calendar-weekday" key={d}>{d}</span>)}
     {Array.from({length:blanks},(_,i)=><span key={'blank'+i} aria-hidden="true"/>)}
     {Array.from({length:count},(_,i)=>{const day=first.slice(0,8)+String(i+1).padStart(2,'0'),items=events.filter(e=>e.day===day),total=items.reduce((s,e)=>s+e.amount_cents,0);return <button key={day} className={'calendar-day '+(day===data.today?'is-today ':'')+(selected===day?'is-selected ':'')+(day<data.today?'is-past':'')} aria-pressed={selected===day} aria-label={`${date(day)}: ${items.length} Zahlungen, ${money(total)}`} onClick={()=>setSelected(selected===day?null:day)}><span>{i+1}</span>{items.length>0&&<><strong>{money(total)}</strong><small>{items.length} {items.length===1?'Zahlung':'Zahlungen'}</small><i aria-hidden="true"/></>}</button>;})}
    </div>
    <p className="payment-explanation">Ab heute für 12 Monate. Die erste Zahlung erfolgt zum Vertragsbeginn, weitere nach dem eingestellten Abbuchungstag und Abrechnungsrhythmus; automatische Verlängerungen sind eingerechnet.</p>
   </section>
   <section className="dashboard-panel payment-agenda"><div className="section-title"><div><h2>{selected?date(selected):'Zahlungen im Monat'}</h2><p>{selected?'Ausgewählter Kalendertag':month(first)+' · ab heute'}</p></div>{selected&&<button onClick={()=>setSelected(null)}>Alle</button>}</div>
    <div key={first+':'+selected} className="payment-agenda-list motion-panel">{shown.length?shown.map(e=><article key={e.id}><div className="payment-agenda-date"><b>{Number(e.day.slice(8))}</b><span>{new Intl.DateTimeFormat('de-DE',{month:'short'}).format(new Date(e.day+'T12:00:00'))}</span></div><div className="payment-agenda-info"><button className="contract-title" onClick={()=>{location.hash='contracts/'+e.contract_id;}}>{e.name}</button><small>{interval[e.billing_interval as keyof typeof interval]}</small><span className={'payment-kind '+e.kind}>{kind[e.kind]}</span></div><strong>{money(e.amount_cents)}</strong></article>):<p className="empty">Keine kommenden Zahlungen {selected?'an diesem Tag':'in diesem Monat'}.</p>}</div>
   </section>
  </div>
  <section className="dashboard-panel payment-projection"><div className="section-title"><div><h2>Monatliche Belastung</h2><p>Fällige Gesamtbeträge gegenüber rechnerischen Monatskosten · laufender Monat ab heute</p></div></div>
   {hasProjection?<><div className="payment-chart-legend"><span><i/>Erwartete Abbuchungen</span><span><i/>Rechnerische Monatskosten</span></div>
   <div className="payment-projection-chart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data.months} accessibilityLayer margin={{top:12,right:20,bottom:8,left:0}}><CartesianGrid stroke="#2b2c32" vertical={false} strokeDasharray="3 5"/><XAxis dataKey="month" tickFormatter={month} tick={{fill:'#aaa5b5',fontSize:11}} minTickGap={20}/><YAxis width={76} tickFormatter={v=>money(Number(v)).replace(',00','')} tick={{fill:'#aaa5b5',fontSize:10}}/><Tooltip cursor={{fill:'#bda0ef',fillOpacity:0.07}} isAnimationActive={false} content={tooltip=><ChartTooltip {...tooltip} formatLabel={month} labels={{amount_cents:'Erwartete Abbuchungen',monthly_cents:'Rechnerische Monatskosten'}}/>}/><Bar dataKey="amount_cents" fill="#b6a0ee" radius={[4,4,0,0]} maxBarSize={34} isAnimationActive={false}/><Line dataKey="monthly_cents" stroke="#83c6b0" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false}/></ComposedChart></ResponsiveContainer></div>
   </>:<p className="empty">Keine fälligen Beiträge oder rechnerischen Monatskosten für die nächsten 12 Monate vorhanden.</p>}
   <p className="payment-explanation">Am Fälligkeitstag werden Beiträge automatisch als Zahlungen gespeichert. Es erfolgt kein Bankabgleich. „Als bezahlt erfasst“ verwendet das gespeicherte Zahlungsdatum und zählt nicht zu den noch fälligen Beträgen. Monatskosten verteilen Jahresbeiträge auf 12 und Quartalsbeiträge auf 3 Monate; bei Vertragsbeginn oder -ende im Monat wird der volle Vergleichswert angesetzt.</p>
  </section>
 </div>;
}

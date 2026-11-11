import {ChartTooltip} from '../components/charts/ChartTooltip';
import {Bar,BarChart,CartesianGrid,Cell,LabelList,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {CalendarDays,ChartNoAxesCombined,Crown,Layers,RefreshCw} from 'lucide-react';
import {CategoryCosts} from '../components/insights/CategoryCosts';
import {ExpensiveContracts} from '../components/insights/ExpensiveContracts';
import type {ContractPanelProps} from '../types/contracts';

import {money,month} from '../lib/format';
import {usePaymentOverview} from '../lib/usePaymentOverview';
import {currentInsightContracts,insightMetrics} from '../lib/insights';
import './insights.css';

const intervals=[{key:'monthly',label:'Monatliche Abrechnung',color:'#c4a7f1'},{key:'quarterly',label:'Vierteljährliche Abrechnung',color:'#8fafd8'},{key:'yearly',label:'Jährliche Abrechnung',color:'#796397'}] as const;

export default function InsightsPage(props:ContractPanelProps){
 const {data,error,pending,retry}=usePaymentOverview(props.contracts,props.loading);
 const metrics=data?insightMetrics(props.contracts,data):null;
 const waiting=props.loading||pending,basis=!!data&&(props.contracts.length>0||data.events.length>0);
 const amounts=metrics&&basis&&!waiting;
 const activeProps={...props,contracts:metrics?.current??currentInsightContracts(props.contracts,props.today),today:data?.today??props.today};
 const rhythmTotal=metrics?Object.values(metrics.rhythm).reduce((s,v)=>s+v,0):0;
 return <section className="insights-page" aria-label="Insights">
  <p className="insights-intro">Plane deine nächsten zwölf Monate.</p>
  {error&&<div className="error" role="alert"><p>{error}</p><button onClick={retry}><RefreshCw size={16}/>Erneut versuchen</button></div>}
  <div className="insights-metrics">
   <article><CalendarDays/><div><span>Nächste 12 Monate</span><strong>{amounts?money(metrics.total):'—'}</strong><small>Erwartete Abbuchungen ab heute</small></div></article>
   <article><Crown/><div><span>Teuerster Monat</span><strong>{amounts&&metrics.peak?`${month(metrics.peak.month)} · ${money(metrics.peak.amount_cents)}`:'—'}</strong><small>{amounts&&!metrics.peak?'Keine kommenden Beiträge fällig':'Monat mit der höchsten Belastung'}</small></div></article>
   <article><Layers/><div><span>Monatlicher Vergleichswert</span><strong>{amounts&&metrics.current.length?money(metrics.comparison):'—'}</strong><small>Aktuell laufende Verträge, anteilig pro Monat</small></div></article>
  </div>
  <article className="dashboard-panel insights-projection">
   <div className="section-title"><div><h2><ChartNoAxesCombined size={22}/>Erwartete Abbuchungen</h2><p>Laufender und folgende elf Kalendermonate, nur noch fällige Beiträge ab heute. Vergleichswert: aktuelle Monatskosten, Jahresbeiträge durch 12 und Quartalsbeiträge durch 3 geteilt.</p></div><div className="insights-total"><span>Summe · nächste 12 Monate</span><strong>{amounts?money(metrics.total):'—'}</strong></div></div>
   {waiting?<p className="empty" role="status">Prognose wird geladen …</p>:!data?<p className="empty">Die Prognose ist derzeit nicht verfügbar.</p>:!basis?<p className="empty">Noch keine Vertragsdaten für eine Kostenprognose vorhanden.</p>:!metrics?.total?<p className="empty">In den nächsten zwölf Monaten sind keine Beiträge mehr fällig.</p>:<>
    <div className="insights-chart" role="img" aria-label={`Erwartete Abbuchungen: ${money(metrics.total)}. Teuerster Monat: ${metrics.peak?month(metrics.peak.month):'keiner'}.`}>
     <ResponsiveContainer width="100%" height="100%"><BarChart data={metrics.months} margin={{top:28,right:26,bottom:8,left:0}} accessibilityLayer>
      <CartesianGrid stroke="#2c3e50" vertical={false}/><XAxis dataKey="month" tickFormatter={month} tick={{fill:'#b5c1d4',fontSize:11}} tickLine={false} minTickGap={16}/><YAxis width={78} domain={[0,(max:number)=>Math.max(max,metrics.comparison)*1.14]} tickFormatter={v=>money(Number(v)).replace(',00','')} tick={{fill:'#b5c1d4',fontSize:11}} axisLine={false} tickLine={false}/>
      <Tooltip cursor={{fill:'#bda0ef',fillOpacity:0.07}} isAnimationActive={false} content={tooltip=><ChartTooltip {...tooltip} formatLabel={month} labels={{amount_cents:'Erwartete Abbuchungen'}}/>}/>
      <ReferenceLine y={metrics.comparison} stroke="#cfb2f8" strokeDasharray="7 5" strokeWidth={2}/>
      <Bar dataKey="amount_cents" radius={[6,6,0,0]} maxBarSize={84} isAnimationActive={false}>{metrics.months.map(point=><Cell key={point.month} fill={point.month===metrics.peak?.month?'#bda0ef':'#68678e'}/>)}<LabelList dataKey="amount_cents" position="top" className="insights-bar-label" formatter={v=>Number(v)>0?money(Number(v)):''} fill="#eae4f6" fontSize={11}/></Bar>
     </BarChart></ResponsiveContainer>
    </div>
    <div className="insights-chart-key"><span><i/>Erwartete Abbuchungen</span><span><i/>{`Monatlicher Vergleichswert (${money(metrics.comparison)})`}</span></div>
    <details className="insights-month-values"><summary>Monatsbeträge im Detail</summary><ul>{metrics.months.map(point=><li key={point.month}><span>{month(point.month)}</span><strong>{money(point.amount_cents)}</strong></li>)}</ul></details>
   </>}
   {data?.warnings.map((warning,index)=><p className="insights-warning" role="status" key={index}>{warning}</p>)}
  </article>
  <div className="insights-lower-grid">
   <CategoryCosts {...activeProps}/>
   <article className="dashboard-panel insights-rhythm"><div className="section-title"><div><h2><Layers size={22}/>Abrechnungsrhythmus</h2><p>Anteil der erwarteten Abbuchungen in den nächsten zwölf Monaten.</p></div></div>
    {waiting?<p className="empty" role="status">Abrechnungsrhythmus wird geladen …</p>:!rhythmTotal?<p className="empty">Keine kommenden Beiträge für diese Aufteilung vorhanden.</p>:<><div className="rhythm-bar" aria-hidden="true">{intervals.map(item=>{const value=metrics!.rhythm[item.key];return value>0?<div key={item.key} style={{flexGrow:value,background:item.color}}><span>{value/rhythmTotal>.15?money(value):''}</span></div>:null;})}</div><ul className="rhythm-legend">{intervals.map(item=><li key={item.key}><i style={{background:item.color}}/><span>{item.label}<small>{new Intl.NumberFormat('de-DE',{maximumFractionDigits:1}).format(metrics!.rhythm[item.key]/rhythmTotal*100)} %</small></span><strong>{money(metrics!.rhythm[item.key])}</strong></li>)}</ul></>}
   </article>
  </div>
  <ExpensiveContracts {...activeProps}/>
 </section>;
}

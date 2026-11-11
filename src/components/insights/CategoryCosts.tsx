import {ChartTooltip} from '../charts/ChartTooltip';
import {Cell,Pie,PieChart,ResponsiveContainer,Tooltip} from 'recharts';
import {ChartPie} from 'lucide-react';
import type {ContractPanelProps} from '../../types/contracts';
import {money,monthly} from '../../lib/format';
import {colors} from '../charts/theme';
export function CategoryCosts({contracts,today,loading}:ContractPanelProps){
 const grouped=new Map<string,number>();
 const activeContracts=contracts.filter(contract=>contract.start_date<=today);
 for(const contract of activeContracts)grouped.set(contract.category,(grouped.get(contract.category)||0)+monthly(contract));
 const categories=[...grouped].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name));
 const total=categories.reduce((sum,item)=>sum+item.value,0);
 return (
  <article className="dashboard-panel categories-panel">
   <div className="section-title"><div><h2><ChartPie size={18}/> Kosten nach Kategorien</h2><p>Monatliche Kosten, anteilig umgerechnet</p></div></div>
   {loading?<p className="empty" role="status">Kategorien werden geladen …</p>:categories.length===0?<p className="empty">Noch keine aktiven Verträge vorhanden.</p>:<div className="category-breakdown">
    <div className="donut-container" aria-hidden="true">
     <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categories} dataKey="value" nameKey="name" innerRadius="69%" outerRadius="93%" paddingAngle={3} stroke="none" isAnimationActive={false}>{categories.map((item,index)=><Cell key={item.name} fill={colors[index%colors.length]}/>)}</Pie><Tooltip cursor={false} isAnimationActive={false} content={tooltip=><ChartTooltip {...tooltip} category/>}/></PieChart></ResponsiveContainer>
     <div className="donut-center"><strong>{money(total)}</strong><span>pro Monat</span></div>
    </div>
    <ul className="category-legend">{categories.map((item,index)=><li key={item.name}><span className="category-dot" style={{background:colors[index%colors.length]}}/><span className="category-label">{item.name}<small>{new Intl.NumberFormat('de-DE',{maximumFractionDigits:1}).format(total?item.value/total*100:0)} %</small></span><strong>{money(item.value)}</strong></li>)}</ul>
   </div>}
  </article>
 );
}

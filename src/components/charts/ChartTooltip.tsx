import {money} from '../../lib/format';
import './charts.css';
type Entry={value?:unknown;name?:unknown;dataKey?:unknown;color?:string;fill?:string;payload?:{name?:string;fill?:string}};
export function ChartTooltip({active,payload,label,formatLabel,labels={},category=false}:{active?:boolean;payload?:readonly Entry[];label?:unknown;formatLabel?:(value:string)=>string;labels?:Record<string,string>;category?:boolean}){
 if(!active||!payload?.length)return null;
 const title=category?payload[0].payload?.name:label!=null?(formatLabel?formatLabel(String(label)):String(label)):undefined;
 return <div className="chart-tooltip">
  {title&&<p className="chart-tooltip-title">{title}</p>}
  {payload.map((entry,index)=><div className="chart-tooltip-row" key={String(entry.dataKey??entry.name)+index}><span className="chart-tooltip-label"><i style={{background:entry.color??entry.fill??entry.payload?.fill??'#bda0ef'}}/>{category?'Monatliche Kosten':labels[String(entry.dataKey)]??String(entry.name??'Betrag')}</span><strong>{money(Number(entry.value))}</strong></div>)}
 </div>;
}

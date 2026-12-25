import {ChartTooltip} from '../charts/ChartTooltip';
import {useEffect,useRef,useState} from 'react';
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {ChartNoAxesCombined,RefreshCw} from 'lucide-react';
import type {ContractPanelProps} from '../../types/contracts';
import {money,date,month} from '../../lib/format';

type Forecast={month:string;amount_cents:number};
export function CostForecast({contracts,loading}:ContractPanelProps){
 const loaded=useRef(false);
 const [range,setRange]=useState<'months'|'days'>('months');
 const [dailyForecast,setDailyForecast]=useState<Forecast[]>([]);
 const daily=range==='days';
 const formatTick=(value:string)=>daily?new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit'}).format(new Date(value+'T12:00:00')):month(value);
 const [forecast,setForecast]=useState<Forecast[]>([]);
 const points=range==='days'?dailyForecast:forecast;
 const [forecastError,setForecastError]=useState('');
 const [forecastLoading,setForecastLoading]=useState(true);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(loading)return;
  const controller=new AbortController();
  setForecastLoading(!loaded.current);setForecastError('');
  async function load(){
   try{
    const response=await fetch('/api/dashboard',{signal:controller.signal});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Die Kostenvorschau konnte nicht geladen werden.');
    if(controller.signal.aborted)return;
    loaded.current=true;
    setForecast(data.forecast);
    setDailyForecast(data.daily_forecast.map((point:{day:string;amount_cents:number})=>({month:point.day,amount_cents:point.amount_cents})));
   }catch(error){if(!controller.signal.aborted)setForecastError(error instanceof Error?error.message:'Die Kostenvorschau konnte nicht geladen werden.');}
   finally{if(!controller.signal.aborted)setForecastLoading(false);}
  }
  void load();return ()=>controller.abort();
 },[contracts,loading,attempt]);
 return (
  <article className="dashboard-panel forecast-panel">
   <div className="section-title"><div><h2><ChartNoAxesCombined size={18}/> Kostenprognose</h2><p>Fällige Beiträge ab heute · {daily?'nächste 21 Tage':'nächste 12 Monate'}</p></div></div>
   <div className="forecast-tabs" role="tablist" aria-label="Zeitraum der Kostenentwicklung" onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'days':event.key==='End'?'months':range==='months'?'days':'months';setRange(next);document.getElementById('forecast-tab-'+next)?.focus();}}>
    <button id="forecast-tab-days" role="tab" aria-selected={daily} aria-controls="forecast-panel" tabIndex={daily?0:-1} onClick={()=>setRange('days')}>21 Tage</button>
    <button id="forecast-tab-months" role="tab" aria-selected={!daily} aria-controls="forecast-panel" tabIndex={daily?-1:0} onClick={()=>setRange('months')}>12 Monate</button>
   </div>
   <div key={range} className="motion-panel" id="forecast-panel" role="tabpanel" aria-labelledby={'forecast-tab-'+range}>
   {forecastLoading||loading?<p className="empty" role="status">Kostenvorschau wird berechnet …</p>:forecastError?<div className="insight-error" role="alert"><p>{forecastError}</p><button onClick={()=>setAttempt(value=>value+1)}><RefreshCw size={15}/>Erneut versuchen</button></div>:!points.some(point=>point.amount_cents>0)?<p className="empty">{daily?'In den nächsten 21 Tagen sind keine Beiträge fällig.':'In den nächsten 12 Monaten sind keine Beiträge fällig.'}</p>:<>
    <div className="forecast-chart" aria-label={daily?'Fällige Beiträge pro Tag, heute und die folgenden 20 Tage':'Fällige Beiträge pro Monat'}>
     <ResponsiveContainer width="100%" height="100%"><AreaChart data={points} margin={{top:15,right:14,left:0,bottom:0}} accessibilityLayer>
      <defs><linearGradient id="cost-forecast-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#91edce" stopOpacity={0.28}/><stop offset="100%" stopColor="#91edce" stopOpacity={0.01}/></linearGradient></defs>
      <CartesianGrid stroke="#2c3e50" vertical={false} strokeDasharray="3 5"/>
      <XAxis dataKey="month" tickFormatter={formatTick} stroke="#3b3b44" tick={{fill:'#b1c0d2',fontSize:10}} tickLine={false} minTickGap={25} dy={8}/>
      <YAxis tickFormatter={value=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(Number(value)/100)} tick={{fill:'#b1c0d2',fontSize:10}} axisLine={false} tickLine={false} width={62}/>
      <Tooltip cursor={{stroke:'#91edce',strokeOpacity:0.3,strokeDasharray:'4 4'}} isAnimationActive={false} content={tooltip=><ChartTooltip {...tooltip} formatLabel={value=>daily?date(value):month(value)} labels={{amount_cents:'Fällige Beiträge'}}/>}/>
      <Area type="linear" dataKey="amount_cents" stroke="#91edce" strokeWidth={2} fill="url(#cost-forecast-fill)" isAnimationActive={false} dot={{r:3,fill:'#91edce',stroke:'#102031',strokeWidth:2}}/>
     </AreaChart></ResponsiveContainer>
    </div>
   </>}
   </div>
  </article>
 );
}

import {ArrowDownUp} from 'lucide-react';
import type {ContractPanelProps} from '../../types/contracts';
import {money,monthly} from '../../lib/format';
export function ExpensiveContracts({contracts,today,loading,onEdit}:ContractPanelProps){
 const activeContracts=contracts.filter(contract=>contract.start_date<=today);
 const expensive=[...activeContracts].sort((a,b)=>monthly(b)-monthly(a)||a.name.localeCompare(b.name)).slice(0,5);
 return (
  <article className="dashboard-panel">
   <div className="section-title"><div><h2><ArrowDownUp size={18}/> Teuerste Verträge</h2><p>Top 5 nach monatlichem Vergleichswert</p></div></div>
   {loading?<p className="empty" role="status">Verträge werden geladen …</p>:expensive.length===0?<p className="empty">Noch keine aktiven Verträge vorhanden.</p>:<ol className="summary-list expensive-list">{expensive.map((contract,index)=><li key={contract.id}><span className="ranking">{index+1}</span><div className="ranking-contract"><button className="contract-title" onClick={()=>onEdit(contract)} aria-haspopup="dialog">{contract.name}</button><div className="cost-bar"><span style={{width:`${monthly(expensive[0])?monthly(contract)/monthly(expensive[0])*100:0}%`}}/></div></div><div className="summary-amount"><strong>{money(monthly(contract))}</strong><small>pro Monat</small></div></li>)}</ol>}
  </article>
 );
}

import {CalendarDays} from 'lucide-react';
import type {ContractPanelProps} from '../../types/contracts';
import {money,date} from '../../lib/format';
export function UpcomingPayments({contracts,loading,onEdit}:ContractPanelProps){
 const payments=contracts.filter(c=>c.next_payment!==null).sort((a,b)=>a.next_payment!.localeCompare(b.next_payment!)||a.name.localeCompare(b.name)).slice(0,5);
 return (
  <article className="dashboard-panel">
   <div className="section-title"><div><h2><CalendarDays size={18}/> Nächste Zahlungen</h2><p>Die nächsten fünf Fälligkeiten nach Vertragsbeginn</p></div></div>
   {loading?<p className="empty" role="status">Zahlungen werden geladen …</p>:payments.length===0?<p className="empty">Keine anstehenden Zahlungen.</p>:<ul className="summary-list">{payments.map(contract=><li key={contract.id}><div><button className="contract-title" onClick={()=>onEdit(contract)} aria-haspopup="dialog">{contract.name}</button><small>{date(contract.next_payment!)}</small></div><div className="summary-amount"><strong>{money(contract.price_cents)}</strong><small>{contract.billing_interval==='yearly'?'Jahresbeitrag':contract.billing_interval==='quarterly'?'Quartalsbeitrag':'Monatsbeitrag'}</small></div></li>)}</ul>}
   <p className="panel-note">Berechnete Fälligkeiten, keine Bestätigung tatsächlicher Abbuchungen.</p>
  </article>
 );
}

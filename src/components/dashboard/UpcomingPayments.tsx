import {CalendarDays} from 'lucide-react';
import type {ContractPanelProps} from '../../types/contracts';
import {usePaymentOverview} from '../../lib/usePaymentOverview';
import {money,date} from '../../lib/format';
export function UpcomingPayments({contracts,loading,onOpen}:ContractPanelProps){
 const {data,error,pending,retry}=usePaymentOverview(contracts,loading);
 const payments=data?.upcoming??[];
 return (
  <article className="dashboard-panel">
   <div className="section-title"><div><h2><CalendarDays size={18}/> Nächste Zahlungen</h2><p>Die nächsten fünf offenen Zahlungsereignisse</p></div></div>
   {loading||pending?<p className="empty" role="status">Zahlungen werden geladen …</p>:error?<div className="insight-error" role="alert"><p>{error}</p><button onClick={retry}>Erneut versuchen</button></div>:payments.length===0?<p className="empty">Keine anstehenden Zahlungen.</p>:<ul className="summary-list">{payments.map(contract=><li key={contract.id}><div><button className="contract-title" onClick={()=>{location.hash='contracts/'+contract.contract_id;}}>{contract.name}</button><small>{date(contract.day)}</small></div><div className="summary-amount"><strong>{money(contract.amount_cents)}</strong><small>{contract.billing_interval==='yearly'?'Jahresbeitrag':contract.billing_interval==='quarterly'?'Quartalsbeitrag':'Monatsbeitrag'}</small></div></li>)}</ul>}
   {!!data?.overdue.length&&<p className="form-error" style={{padding:'0 20px'}}>{money(data.overdue_cents)} aus {data.overdue.length} offenen, überfälligen Beträgen. <a href="#payments">Zahlungen ansehen</a></p>}<p className="panel-note">Berechnete Fälligkeiten, keine Bestätigung tatsächlicher Abbuchungen.</p>
  </article>
 );
}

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
   {loading||pending?<p className="empty" role="status">Zahlungen werden geladen …</p>:error?<div className="insight-error" role="alert"><p>{error}</p><button onClick={retry}>Erneut versuchen</button></div>:payments.length===0?<p className="empty">Keine anstehenden Zahlungen.</p>:<ul className="summary-list payment-preview">{payments.map(payment=>{const contract=contracts.find(c=>c.id===payment.contract_id);return <li key={payment.id}><span className="service-logo" aria-hidden="true">{Array.from(payment.name.trim())[0]?.toLocaleUpperCase('de-DE')||'?'}</span><div className="payment-preview-name"><button className="contract-title" onClick={()=>{if(contract)onOpen(contract);else location.hash='contracts/'+payment.contract_id;}}>{payment.name}</button><small>{contract?.category}</small></div><div className="summary-amount"><strong>{money(payment.amount_cents)}</strong><small>{payment.billing_interval==='yearly'?'pro Jahr':payment.billing_interval==='quarterly'?'pro Quartal':'pro Monat'}</small></div><span className="preview-date"><CalendarDays size={17}/>{date(payment.day)}</span></li>;})}</ul>}
   {!!data?.overdue.length&&<p className="form-error" style={{padding:'0 20px'}}>{money(data.overdue_cents)} aus {data.overdue.length} offenen, überfälligen Beträgen. <a href="#payments">Zahlungen ansehen</a></p>}<p className="panel-note">Berechnete Fälligkeiten, keine Bestätigung tatsächlicher Abbuchungen.</p>
  </article>
 );
}

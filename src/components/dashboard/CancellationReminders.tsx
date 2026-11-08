import {Bell} from 'lucide-react';
import type {ContractPanelProps} from '../../types/contracts';
import {date,days} from '../../lib/format';

export function CancellationReminders({contracts,today,loading,onOpen}:ContractPanelProps){
 const ordered=contracts.filter(c=>c.status!=='cancelled').sort((a,b)=>a.cancellation_deadline.localeCompare(b.cancellation_deadline));
 const visible=ordered.filter(c=>{const remaining=days(c.cancellation_deadline,today);return remaining>=0&&remaining<=30;});
 const dueCount=visible.filter(c=>c.cancellation_deadline>=today&&c.reminders.some(r=>r.remind_on<=today)).length;
 return <section className="dashboard-panel cancellation-panel" aria-label="Kündigungen und Erinnerungen">
  <div className="section-title"><div><h2><Bell size={18}/> Kündigungserinnerungen</h2><p>In-App · {dueCount} {dueCount===1?'Vertrag mit fälliger Erinnerung':'Verträge mit fälliger Erinnerung'}</p></div></div>
  {loading?<p className="empty" role="status">Fristen werden geladen …</p>:<div className="cancellation-list">{visible.map(contract=>{
   const remaining=days(contract.cancellation_deadline,today);
   const next=contract.reminders.filter(reminder=>reminder.remind_on>today).sort((a,b)=>a.remind_on.localeCompare(b.remind_on))[0];
   const previous=contract.previous_deadline;
   return <article key={contract.id} className={'cancellation-card '+(remaining<0?'overdue':remaining<=7?'critical':remaining<=30?'approaching':'')}>
    <div className="cancellation-heading"><button className="contract-title" onClick={()=>onOpen(contract)}>{contract.name}</button><span className="deadline-badge">{remaining<0?'Frist verstrichen':remaining===0?'Heute':`${remaining} Tage`}</span></div>
    <dl><div><dt>Letzter Kündigungstag</dt><dd>{date(contract.cancellation_deadline)}</dd></div><div><dt>Kündigung wirksam zum</dt><dd>{date(contract.cancellation_end_date)}</dd></div></dl>
    {previous&&days(today,previous)<=7&&<p className="missed-notice">Die vorherige Frist ({date(previous)}) ist verstrichen. Die Verlängerung ist berücksichtigt.</p>}
    {remaining<0&&<p className="missed-notice">Der letzte Kündigungstag ist bereits vorbei. Der Vertrag endet ohne automatische Verlängerung.</p>}
    {next&&remaining>=0&&<p className="next-reminder">Nächste Erinnerung: {date(next.remind_on)}</p>}
   </article>;
  })}{!visible.length&&<p className="empty">Keine Kündigungsfristen in den nächsten 30 Tagen.</p>}</div>}
 </section>;
}

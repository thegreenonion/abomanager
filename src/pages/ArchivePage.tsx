import {useEffect,useState} from 'react';
import {Archive,Search,RefreshCw,ArrowUpRight,Receipt,Wallet} from 'lucide-react';
import {date,money} from '../lib/format';
import type {ArchiveData} from '../types/archive';
import './archive.css';

export default function ArchivePage({version=0}:{version?:number}){
 const [data,setData]=useState<ArchiveData|null>(null);
 const [error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const [search,setSearch]=useState(''),[category,setCategory]=useState(''),[sort,setSort]=useState('end');
 useEffect(()=>{
  const controller=new AbortController();setError('');
  async function load(){
   try{
    const response=await fetch('/api/archive',{signal:controller.signal});
    const body=await response.json();
    if(!response.ok)throw new Error(body.error||'Das Archiv konnte nicht geladen werden.');
    if(!controller.signal.aborted){setData(body);setError('');}
   }catch(error){if(!controller.signal.aborted)setError(error instanceof Error?error.message:'Das Archiv konnte nicht geladen werden.');}
  }
  void load();const timer=window.setInterval(()=>void load(),60000);
  return ()=>{controller.abort();window.clearInterval(timer);};
 },[version,attempt]);
 if(error)return <div className="error" role="alert"><p>{error}</p><button onClick={()=>setAttempt(v=>v+1)}><RefreshCw size={16}/>Erneut versuchen</button></div>;
 if(!data)return <p className="empty" role="status">Archiv wird geladen …</p>;
 const contracts=data.contracts;
 const paidCount=contracts.reduce((sum,c)=>sum+c.paid_count,0);
 const total=contracts.reduce((sum,c)=>sum+c.paid_total_cents,0);
 const shown=contracts.filter(c=>(!category||c.category===category)&&`${c.name} ${c.provider}`.toLocaleLowerCase('de-DE').includes(search.trim().toLocaleLowerCase('de-DE')))
  .sort((a,b)=>sort==='cost'?b.paid_total_cents-a.paid_total_cents||a.name.localeCompare(b.name,'de'):sort==='duration'?b.active_days-a.active_days||a.name.localeCompare(b.name,'de'):b.end_date.localeCompare(a.end_date)||a.name.localeCompare(b.name,'de'));
 return <div className="archive-page">
  <p className="archive-intro">Abgeschlossene Verträge und ihre gespeicherte Zahlungshistorie.</p>
  <section className="archive-metrics" aria-label="Archivkennzahlen">
   <article><Archive size={22}/><div><span>Abgeschlossene Verträge</span><strong>{contracts.length}</strong></div></article>
   <article><Wallet size={22}/><div><span>Insgesamt bezahlt</span><strong>{paidCount?money(total):'—'}</strong><small>{paidCount?'Summe der gespeicherten Zahlungen':'Noch keine Zahlungen gespeichert'}</small></div></article>
   <article><Receipt size={22}/><div><span>Erfasste Zahlungen</span><strong>{paidCount}</strong><small>{contracts.filter(c=>!c.paid_count).length} Verträge ohne Zahlungshistorie</small></div></article>
  </section>
  {!contracts.length?<section className="dashboard-panel empty"><Archive size={28}/><h2>Noch keine abgeschlossenen Verträge</h2><p>Beendete und ausgelaufene gekündigte Verträge erscheinen hier automatisch. Laufende Verträge findest du in der Übersicht.</p><a className="back-link" href="#dashboard">Zur Übersicht <ArrowUpRight size={16}/></a></section>:<section className="dashboard-panel" aria-label="Archivierte Verträge">
   <div className="archive-toolbar">
    <label className="search"><Search size={18}/><input aria-label="Archiv durchsuchen" placeholder="Vertrag oder Anbieter suchen …" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <label>Kategorie<select aria-label="Archiv nach Kategorie filtern" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Alle Kategorien</option>{[...new Set(contracts.map(c=>c.category))].sort().map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Sortierung<select aria-label="Archiv sortieren" value={sort} onChange={e=>setSort(e.target.value)}><option value="end">Zuletzt beendet</option><option value="cost">Höchste Gesamtkosten</option><option value="duration">Längste Laufzeit</option></select></label>
   </div>
   <ul className="archive-list">{shown.map(c=><li key={c.id} className="archive-contract">
    <div className="archive-contract-heading"><span className="service-logo" aria-hidden="true">{Array.from(c.name.trim())[0]?.toLocaleUpperCase('de-DE')||'?'}</span><div><a className="archive-title" href={`#contracts/${c.id}?from=archive`}>{c.name}<ArrowUpRight size={17}/></a><small>{c.provider} · {c.category}</small></div><span className="archive-state">{c.cancellation_effective_date||c.status==='cancelled'?'Nach Kündigung beendet':'Beendet'}</span></div>
    <dl className="archive-values">
     <div><dt>Vertragszeitraum</dt><dd>{date(c.start_date)} – {date(c.end_date)}</dd><small>Beginn bis Vertragsende (exklusiv)</small></div>
     <div><dt>Gesamte Laufzeit</dt><dd>{c.active_days.toLocaleString('de-DE')} Tage</dd></div>
     <div className="archive-paid"><dt>Insgesamt bezahlt</dt><dd>{c.paid_count?money(c.paid_total_cents):'—'}</dd><small>{c.paid_count?`${c.paid_count} gespeicherte ${c.paid_count===1?'Zahlung':'Zahlungen'}`:'Keine gespeicherten Zahlungen'}</small></div>
     <div><dt>Durchschnitt je Zahlung</dt><dd>{c.average_payment_cents===null?'—':money(c.average_payment_cents)}</dd></div>
     <div><dt>Letzter vereinbarter Beitrag</dt><dd>{money(c.price_cents)} <span>{c.billing_interval==='yearly'?'pro Jahr':c.billing_interval==='quarterly'?'pro Quartal':'pro Monat'}</span></dd></div>
     <div><dt>Erste / letzte Zahlung</dt><dd>{c.first_payment_date&&c.last_payment_date?`${date(c.first_payment_date)} / ${date(c.last_payment_date)}`:'Keine Zahlungshistorie vorhanden'}</dd></div>
    </dl>
   </li>)}</ul>
   {!shown.length&&<p className="empty">Keine Verträge für diese Suche oder Kategorie gefunden.</p>}
   <div className="table-footer"><span>{shown.length} von {contracts.length} Verträgen</span><span>Gespeicherte Zahlungen; kein Bankabgleich. Fehlende Buchungen werden nicht geschätzt.</span></div>
  </section>}
 </div>;
}

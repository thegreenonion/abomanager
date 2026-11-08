import React,{useEffect,useState} from 'react';
import {LayoutDashboard,CalendarDays,ChartNoAxesCombined,Layers,Plus,ChevronDown,X,Check,RefreshCw,AlertCircle,FileUp} from 'lucide-react';
import {readRoute} from './routes';
import {ContractFormDialog} from '../components/contracts/ContractFormDialog';
import '../components/contracts/contracts.css';
import {PdfImportDialog} from '../components/contracts/PdfImportDialog';
import type {ContractExtraction} from '../../shared/contract-import';
import type {ContractInput} from '../../shared/contract-input';
const DashboardPage=React.lazy(()=>import('../pages/DashboardPage'));
const PaymentsPage=React.lazy(()=>import('../pages/PaymentsPage'));
const InsightsPage=React.lazy(()=>import('../pages/InsightsPage'));
const ContractDetailPage=React.lazy(()=>import('../pages/ContractDetailPage'));
import type {Contract} from '../types/contracts';
export default function App(){
 const [route,setRoute]=useState(readRoute);
 const page=route.page;
 function openContract(contract:Contract){location.hash='contracts/'+contract.id;}
 const [detailVersion,setDetailVersion]=useState(0);
 useEffect(()=>{const change=()=>{setRoute(readRoute());window.scrollTo({top:0});};window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change);},[]);
 const [contracts,setContracts]=useState<Contract[]>([]),[today,setToday]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState(''),[modal,setModal]=useState(false),[notice,setNotice]=useState('');
 const [editing,setEditing]=useState<Contract|null>(null);
 const [formSession,setFormSession]=useState(0);
 const [importOpen,setImportOpen]=useState(false);
 const [extraction,setExtraction]=useState<ContractExtraction|undefined>();
 function openForm(contract:Contract|null){setEditing(contract);setExtraction(undefined);setFormSession(v=>v+1);setModal(true);}
 function openImport(){setImportOpen(true);}
 function reviewImport(result:ContractExtraction){setImportOpen(false);setEditing(null);setExtraction(result);setFormSession(v=>v+1);setModal(true);}
 function closeForm(){setModal(false);setExtraction(undefined);setEditing(null);}
 function saved(input:ContractInput){closeForm();setDetailVersion(v=>v+1);setNotice(input.start_date>today?'Vertrag gespeichert. Er ist bis zum Vertragsbeginn als geplant sichtbar.':editing?'Vertragsänderung gespeichert.':'Vertrag erfolgreich gespeichert.');void load();}
 async function load(background=false){if(!background){setLoading(true);setError('');}try{const response=await fetch('/api/contracts');if(!response.ok){const body=await response.json();throw new Error(body.error);}const data=await response.json();setContracts(data.contracts);setToday(data.today);setError('');}catch(e){setError(e instanceof Error?e.message:'Die Verträge konnten nicht geladen werden.');}finally{setLoading(false);}}
 useEffect(()=>{void load();const timer=window.setInterval(()=>{void load(true);},60000);return ()=>window.clearInterval(timer);},[]);
 return <div className="shell"><aside className="sidebar"><a href="#" className="brand"><span className="brand-symbol"><Layers size={23}/></span>abo<span className="brand-dot">.</span></a><div className="workspace"><span className="avatar">M</span><div>Mein Workspace</div><ChevronDown size={15}/></div><p className="nav-label">WORKSPACE</p><nav aria-label="Hauptnavigation"><a className={'nav-item '+(page==='dashboard'?'selected':'')} href="#dashboard" aria-label="Dashboard" aria-current={page==='dashboard'?'page':undefined}><LayoutDashboard size={18}/>Dashboard{page==='dashboard'&&<span className="nav-indicator"/>}</a><a className={'nav-item '+(page==='insights'?'selected':'')} href="#insights" aria-label="Insights" aria-current={page==='insights'?'page':undefined}><ChartNoAxesCombined size={18}/>Insights{page==='insights'&&<span className="nav-indicator"/>}</a><a className={'nav-item '+(page==='payments'?'selected':'')} href="#payments" aria-current={page==='payments'?'page':undefined}><CalendarDays size={18}/>Zahlungen{page==='payments'&&<span className="nav-indicator"/>}</a></nav><div className="sidebar-bottom"><div className="profile"><span className="avatar">M</span><div>Mein Konto<small>Lokaler Workspace</small></div><span className="online"/></div></div></aside>
 <main id={page}><header><div className="breadcrumb">Workspace <span>/</span> <b>{page==='contract'?'Vertragsdetails':page==='payments'?'Zahlungen':page==='insights'?'Insights':'Dashboard'}</b></div></header><div className="content">{page!=='contract'&&<div className="page-heading"><div><h1>{page==='payments'?'Zahlungen':page==='insights'?'Insights':'Abos & Verträge'}</h1></div><div className="heading-actions"><button onClick={openImport}><FileUp size={18}/> PDF importieren</button><button className="primary" onClick={()=>openForm(null)}><Plus size={18}/> Vertrag hinzufügen</button></div></div>}
 {notice&&<div className="success" role="status"><Check size={17}/>{notice}<button aria-label="Meldung schließen" onClick={()=>setNotice('')}><X size={16}/></button></div>}
 {error?<div className="error" role="alert"><AlertCircle/><div><strong>Keine Verbindung zu deinen Verträgen</strong><p>{error}</p></div><button onClick={()=>void load()}><RefreshCw size={16}/>Erneut versuchen</button></div>:<React.Suspense fallback={<p className="empty" role="status">Ansicht wird geladen …</p>}>{page==='contract'?<ContractDetailPage key={route.contractId} id={route.contractId!} version={detailVersion} onEdit={openForm}/>:page==='payments'?<PaymentsPage contracts={contracts} today={today} loading={loading} onOpen={openContract}/>:page==='insights'?<InsightsPage contracts={contracts} today={today} loading={loading} onOpen={openContract}/>:<DashboardPage contracts={contracts} today={today} loading={loading} onOpen={openContract}/>}</React.Suspense>}
 </div></main>
 {importOpen&&<PdfImportDialog onClose={()=>setImportOpen(false)} onExtracted={reviewImport}/>}
 {modal&&<ContractFormDialog key={formSession} initial={extraction?.draft??editing??{}} editingId={editing?.id} extraction={extraction} onClose={closeForm} onSaved={saved}/>}

 </div>;
}

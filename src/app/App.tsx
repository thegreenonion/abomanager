import React,{useEffect,useState} from 'react';
import {AccountGate} from './Account';
import {LayoutDashboard,CalendarDays,ChartNoAxesCombined,Layers,Archive,Plus,X,Check,RefreshCw,AlertCircle} from 'lucide-react';
import {readRoute} from './routes';
import {ContractFormDialog} from '../components/contracts/ContractFormDialog';
import '../components/contracts/contracts.css';
import type {ContractInput} from '../../shared/contract-input';
const DashboardPage=React.lazy(()=>import('../pages/DashboardPage'));
const PaymentsPage=React.lazy(()=>import('../pages/PaymentsPage'));
const ArchivePage=React.lazy(()=>import('../pages/ArchivePage'));
const InsightsPage=React.lazy(()=>import('../pages/InsightsPage'));
const ContractDetailPage=React.lazy(()=>import('../pages/ContractDetailPage'));
import type {Contract} from '../types/contracts';
export default function App(){return <AccountGate>{(user,button)=><AuthenticatedApp key={user.id} accountButton={button}/>}</AccountGate>;}
function AuthenticatedApp({accountButton}:{accountButton:React.ReactNode}){
 const [route,setRoute]=useState(readRoute);
 const page=route.page;
 function openContract(contract:Contract){location.hash='contracts/'+contract.id;}
 const [detailVersion,setDetailVersion]=useState(0);
 useEffect(()=>{const change=()=>{setRoute(readRoute());window.scrollTo({top:0});};window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change);},[]);
 const [contracts,setContracts]=useState<Contract[]>([]),[today,setToday]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState(''),[modal,setModal]=useState(false),[notice,setNotice]=useState('');
 const [editing,setEditing]=useState<Contract|null>(null);
 const [formSession,setFormSession]=useState(0);
 function openForm(contract:Contract|null){setEditing(contract);setFormSession(v=>v+1);setModal(true);}
 function closeForm(){setModal(false);setEditing(null);}
 function saved(input:ContractInput){closeForm();setDetailVersion(v=>v+1);setNotice(input.start_date>today?'Vertrag gespeichert. Er ist bis zum Vertragsbeginn als geplant sichtbar.':editing?'Vertragsänderung gespeichert.':'Vertrag erfolgreich gespeichert.');void load();}
 async function load(background=false){if(!background){setLoading(true);setError('');}try{const response=await fetch('/api/contracts');if(!response.ok){const body=await response.json();throw new Error(body.error);}const data=await response.json();setContracts(data.contracts);setToday(data.today);setError('');}catch(e){setError(e instanceof Error?e.message:'Die Verträge konnten nicht geladen werden.');}finally{setLoading(false);}}
 useEffect(()=>{void load();const timer=window.setInterval(()=>{void load(true);},60000);return ()=>window.clearInterval(timer);},[]);
 return <div className="shell"><header className="app-navigation"><a href="#dashboard" className="brand"><span className="brand-symbol"><Layers size={29}/></span>Abo · Vertragsmanager</a><nav aria-label="Hauptnavigation"><a className={'nav-item '+(page==='dashboard'?'selected':'')} href="#dashboard" aria-current={page==='dashboard'?'page':undefined}><LayoutDashboard size={21}/>Übersicht</a><a className={'nav-item '+(page==='insights'?'selected':'')} href="#insights" aria-current={page==='insights'?'page':undefined}><ChartNoAxesCombined size={21}/>Insights</a><a className={'nav-item '+(page==='payments'?'selected':'')} href="#payments" aria-current={page==='payments'?'page':undefined}><CalendarDays size={21}/>Zahlungen</a><a className={'nav-item '+(page==='archive'?'selected':'')} href="#archive" aria-current={page==='archive'?'page':undefined}><Archive size={21}/>Archiv</a></nav><button className="primary" onClick={()=>openForm(null)}><Plus size={20}/> Vertrag hinzufügen</button>{accountButton}</header>
 <main id={page}><div className="content">{page!=='contract'&&page!=='dashboard'&&<div className="page-heading"><h1>{page==='archive'?'Archiv':page==='payments'?'Zahlungen':'Insights \u00b7 Jahresblick'}</h1></div>}
 {notice&&<div className="success" role="status"><Check size={17}/>{notice}<button aria-label="Meldung schließen" onClick={()=>setNotice('')}><X size={16}/></button></div>}
 {error?<div className="error" role="alert"><AlertCircle/><div><strong>Keine Verbindung zu deinen Verträgen</strong><p>{error}</p></div><button onClick={()=>void load()}><RefreshCw size={16}/>Erneut versuchen</button></div>:<React.Suspense fallback={<p className="empty" role="status">Ansicht wird geladen …</p>}><div className="route-view" key={page+':'+(route.contractId??'')}>{page==='contract'?<ContractDetailPage key={route.contractId} id={route.contractId!} version={detailVersion} backToArchive={route.fromArchive} onEdit={openForm} onCancelled={()=>{setDetailVersion(v=>v+1);void load(true);}}/>:page==='archive'?<ArchivePage version={detailVersion}/>:page==='payments'?<PaymentsPage contracts={contracts} today={today} loading={loading} onOpen={openContract}/>:page==='insights'?<InsightsPage contracts={contracts} today={today} loading={loading} onOpen={openContract}/>:<DashboardPage contracts={contracts} today={today} loading={loading} onOpen={openContract}/>}</div></React.Suspense>}
 </div></main>
 {modal&&<ContractFormDialog key={formSession} initial={editing??{}} editingId={editing?.id} onClose={closeForm} onSaved={saved}/>}

 </div>;
}

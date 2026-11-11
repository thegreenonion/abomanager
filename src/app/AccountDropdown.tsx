import {useEffect,useId,useRef,useState} from 'react';
import {ChevronDown,LogOut,UserRound,LoaderCircle,AlertCircle} from 'lucide-react';

export function AccountDropdown({username,busy,error,onLogout}:{username:string;busy:boolean;error:string;onLogout:()=>void}){
 const [open,setOpen]=useState(false);
 const id=useId(),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),logout=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  logout.current?.focus();
  const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
  document.addEventListener('pointerdown',outside);
  return ()=>document.removeEventListener('pointerdown',outside);
 },[open]);
 return <div className="account-dropdown" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}} onKeyDown={e=>{
  if(e.key==='Escape'){e.preventDefault();setOpen(false);trigger.current?.focus();}
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();setOpen(true);logout.current?.focus();}
 }}>
  <button ref={trigger} className={'account-button'+(open?' account-button-open':'')} aria-label={'Account: '+username} aria-haspopup="menu" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}><UserRound size={21}/><span>{username}</span><ChevronDown className="account-chevron" size={15}/></button>
  <div id={id} className={'account-menu'+(open?' account-menu-open':'')} inert={!open} aria-hidden={!open}>
   <div className="account-menu-profile"><span className="account-menu-avatar" aria-hidden="true">{Array.from(username)[0]?.toLocaleUpperCase('de')}</span><div><span className="account-menu-caption">Angemeldet als</span><strong>{username}</strong></div></div>
   <div role="menu" aria-label="Account"><button ref={logout} role="menuitem" className="account-logout" aria-disabled={busy} onClick={()=>{if(!busy)onLogout();}}>{busy?<LoaderCircle size={18} className="account-spinner"/>:<LogOut size={18}/>}<span>{busy?'Wird abgemeldet …':'Abmelden'}</span></button></div>
   {error&&<div className="account-error" role="alert"><AlertCircle size={18}/><span>{error}</span></div>}
  </div>
 </div>;
}

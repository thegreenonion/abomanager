import type {Contract} from '../types/contracts';
export const money=(c:number)=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(c/100);
export const date=(v:string)=>new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(v+'T12:00:00'));
export const monthly=(c:Contract)=>c.price_cents/(c.billing_interval==='yearly'?12:c.billing_interval==='quarterly'?3:1);
export const days=(a:string,b:string)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
export const month=(value:string)=>new Intl.DateTimeFormat('de-DE',{month:'short',year:'2-digit'}).format(new Date(value+'T12:00:00'));

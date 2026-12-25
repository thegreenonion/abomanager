import {afterEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import ContractDetailPage from './ContractDetailPage';

const detail={today:'2026-11-10',contract:{id:'test-contract',name:'Mitgliedschaft',provider:'Anbieter',category:'Sport',status:'active',start_date:'2026-01-01',end_date:'2026-02-01',current_end_date:'2026-12-01',cancellation_end_date:'2026-12-01',cancellation_deadline:'2026-11-17',notice_period:14,notice_unit:'days',notice_rule:'relative',renewal_rule:'monthly',price_cents:2900,billing_interval:'monthly',next_payment:null,reminder_days:[30,14,7]},statistics:{annual_share_percent:100,annual_cost_cents:34800,monthly_cost_cents:2900,paid_count:0,paid_total_cents:0,average_payment_cents:null,active_days:313,annual_rank:1,open_due_cents:0,open_due_count:0},history:[],payments:[]};
afterEach(()=>vi.unstubAllGlobals());

it.each([
 {status:'archived',renewal_rule:'monthly',end_date:'2026-09-01',cancellation_effective_date:null},
 {status:'active',renewal_rule:'none',end_date:'2026-09-01',cancellation_effective_date:null},
 {status:'archived',renewal_rule:'monthly',end_date:'2026-09-01',cancellation_effective_date:'2026-10-01'},
])('zeigt den Inaktivhinweis auch ohne Kündigung für $status/$renewal_rule',async contract=>{
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({...detail,contract:{...detail.contract,...contract}})})));
 render(<ContractDetailPage id="test-contract" version={0} onEdit={vi.fn()}/>);
 const end=contract.cancellation_effective_date?'01. Okt. 2026':'01. Sept. 2026';
 expect(await screen.findByText(`Vertrag seit ${end} inaktiv. Es werden keine weiteren Beiträge gebucht.`)).toBeTruthy();
 expect(screen.queryByText(/Du musst sie selbst beim Anbieter einreichen/)).toBeNull();
});

it('speichert eine Kündigung und aktualisiert danach die Detailansicht und das Portfolio',async()=>{
 let cancelled=false;
 const onCancelled=vi.fn();
 const fetcher=vi.fn(async(_url:string,options?:RequestInit)=>{
  if(options?.method==='POST'){cancelled=true;return {ok:true,json:async()=>({cancellation_effective_date:'2026-12-01'})};}
  return {ok:true,json:async()=>({...detail,contract:{...detail.contract,...(cancelled?{status:'cancelled',cancellation_effective_date:'2026-12-01'}:{})}})};
 });
 vi.stubGlobal('fetch',fetcher);
 render(<ContractDetailPage id="test-contract" version={0} onEdit={vi.fn()} onCancelled={onCancelled}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Vertrag kündigen'}));
 expect(await screen.findByText(/Gekündigt zum 01. Dez. 2026/)).toBeTruthy();
 expect(onCancelled).toHaveBeenCalledOnce();
 expect(fetcher).toHaveBeenCalledWith('/api/contracts/test-contract/cancel',{method:'POST'});
 expect(screen.queryByRole('button',{name:'Vertrag kündigen'})).toBeNull();
});

it('zeigt einen fehlgeschlagenen Kündigungsversuch und lässt einen erneuten Versuch zu',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(_url:string,options?:RequestInit)=>options?.method==='POST'?{ok:false,json:async()=>({error:'Kündigung konnte nicht gespeichert werden.'})}:{ok:true,json:async()=>detail}));
 render(<ContractDetailPage id="test-contract" version={0} onEdit={vi.fn()}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Vertrag kündigen'}));
 expect((await screen.findByRole('alert')).textContent).toContain('Kündigung konnte nicht gespeichert werden.');
 await waitFor(()=>expect((screen.getByRole('button',{name:'Vertrag kündigen'}) as HTMLButtonElement).disabled).toBe(false));
});

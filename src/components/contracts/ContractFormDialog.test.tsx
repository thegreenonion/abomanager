import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import {ContractFormDialog} from './ContractFormDialog';
import type {ContractInput} from '../../../shared/contract-input';
const initial:ContractInput={name:'Beispiel Pro',provider:'Beispiel GmbH',price_cents:12000,billing_interval:'yearly',category:'Software',start_date:'2026-01-01',end_date:'2028-01-01',notice_period:14,notice_unit:'days',notice_rule:'relative',notice_day:null,renewal_rule:'none',reminder_days:[30,14,7],billing_day:null};
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('Contract form',()=>{
 it('verhindert doppeltes Absenden während der Speicherung',async()=>{
  const fetch=vi.fn().mockReturnValue(new Promise(()=>{}));vi.stubGlobal('fetch',fetch);
  render(<ContractFormDialog initial={initial} onClose={vi.fn()} onSaved={vi.fn()}/>);
  const form=screen.getByRole('button',{name:'Vertrag speichern'}).closest('form')!;fireEvent.submit(form);fireEvent.submit(form);expect(fetch).toHaveBeenCalledTimes(1);
 });
 it('schließt beim Herausziehen einer Textauswahl nicht, beim echten Hintergrundklick schon',()=>{
  const close=vi.fn();render(<ContractFormDialog initial={initial} onClose={close} onSaved={vi.fn()}/>);const dialog=screen.getByRole('dialog');
  vi.spyOn(dialog,'getBoundingClientRect').mockReturnValue({left:0,top:0,right:500,bottom:500,width:500,height:500,x:0,y:0,toJSON:()=>({})});
  fireEvent.pointerDown(screen.getByLabelText('Anbieter'),{button:0,pointerId:1,clientX:50,clientY:50});fireEvent.pointerUp(dialog,{pointerId:1,clientX:600,clientY:600});expect(close).not.toHaveBeenCalled();
  fireEvent.pointerDown(dialog,{button:0,pointerId:2,clientX:600,clientY:600});fireEvent.pointerUp(dialog,{pointerId:2,clientX:600,clientY:600});expect(close).toHaveBeenCalledOnce();
 });
});

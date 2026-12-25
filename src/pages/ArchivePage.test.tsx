import {afterEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import ArchivePage from './ArchivePage';
import type {ArchivedContract} from '../types/archive';
import {readRoute} from '../app/routes';

const contract:ArchivedContract={id:'aabb-1234',name:'Altes Fitnessabo',provider:'Sportverein',category:'Gesundheit',price_cents:2900,billing_interval:'monthly',status:'archived',cancellation_effective_date:'2026-11-01',start_date:'2025-11-01',end_date:'2026-11-01',paid_total_cents:34800,paid_count:12,active_days:365,average_payment_cents:2900,first_payment_date:'2025-11-01',last_payment_date:'2026-10-01'};
afterEach(()=>{vi.unstubAllGlobals();location.hash='';});
function mock(contracts:ArchivedContract[]){vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({today:'2026-11-10',contracts})})));}

it('zeigt Zeitraum, echte Gesamtkosten und einen Link zu den Vertragsdetails',async()=>{
 mock([contract]);render(<ArchivePage/>);
 const link=await screen.findByRole('link',{name:'Altes Fitnessabo'});
 expect(link.getAttribute('href')).toBe('#contracts/aabb-1234?from=archive');
 expect(screen.getByText('365 Tage')).toBeTruthy();
 expect(screen.getByText('01. Nov. 2025 – 01. Nov. 2026')).toBeTruthy();
 expect(screen.getAllByText('348,00 €')).toHaveLength(2);
 expect(screen.getByText('12 gespeicherte Zahlungen')).toBeTruthy();
});
it('sucht, filtert und sortiert ohne die Gesamtkennzahlen zu verändern',async()=>{
 mock([contract,{...contract,id:'bb',name:'Software Alt',provider:'Soft',category:'Software',paid_total_cents:50000}]);
 render(<ArchivePage/>);await screen.findByRole('link',{name:'Altes Fitnessabo'});
 fireEvent.change(screen.getByRole('combobox',{name:'Archiv sortieren'}),{target:{value:'cost'}});
 const items=screen.getAllByRole('listitem');expect(within(items[0]).getByRole('link',{name:'Software Alt'})).toBeTruthy();
 fireEvent.change(screen.getByRole('combobox',{name:'Archiv nach Kategorie filtern'}),{target:{value:'Gesundheit'}});
 expect(screen.queryByRole('link',{name:'Software Alt'})).toBeNull();
 fireEvent.change(screen.getByRole('textbox',{name:'Archiv durchsuchen'}),{target:{value:'unbekannt'}});
 expect(screen.getByText('Keine Verträge für diese Suche oder Kategorie gefunden.')).toBeTruthy();
 expect(screen.getByText('848,00 €')).toBeTruthy();
});
it('erklärt ein leeres Archiv und fehlende Zahlungshistorien',async()=>{
 mock([]);const view=render(<ArchivePage/>);
 expect(await screen.findByText('Noch keine abgeschlossenen Verträge')).toBeTruthy();view.unmount();
 mock([{...contract,paid_count:0,paid_total_cents:0,average_payment_cents:null,first_payment_date:null,last_payment_date:null}]);render(<ArchivePage/>);
 expect(await screen.findByText('Keine gespeicherten Zahlungen')).toBeTruthy();
 expect(screen.getByText('Keine Zahlungshistorie vorhanden')).toBeTruthy();
});
it('bietet nach einem Ladefehler einen erneuten Versuch an',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce({ok:false,json:async()=>({error:'Archiv nicht erreichbar.'})}).mockResolvedValue({ok:true,json:async()=>({today:'2026-11-10',contracts:[]})}));
 render(<ArchivePage/>);expect((await screen.findByRole('alert')).textContent).toContain('Archiv nicht erreichbar.');
 fireEvent.click(screen.getByRole('button',{name:'Erneut versuchen'}));
 expect(await screen.findByText('Noch keine abgeschlossenen Verträge')).toBeTruthy();
});
it('erkennt Archivnavigation und den Rückweg aus Vertragsdetails',()=>{
 location.hash='archive';expect(readRoute().page).toBe('archive');
 location.hash='contracts/aabb-1234?from=archive';expect(readRoute()).toEqual({page:'contract',contractId:'aabb-1234',fromArchive:true});
});

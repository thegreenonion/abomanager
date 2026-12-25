import {afterEach,expect,it,vi} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import InsightsPage from './InsightsPage';
afterEach(()=>vi.unstubAllGlobals());
const props={contracts:[],today:'2026-11-11',loading:false,onOpen:vi.fn()};
it('erklärt fehlende Diagrammdaten und behält Kategorien sowie teuerste Verträge bei',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({today:props.today,months:[],events:[],warnings:[]})})));
 render(<InsightsPage {...props}/>);
 expect(await screen.findByText('Noch keine Vertragsdaten für eine Kostenprognose vorhanden.')).toBeTruthy();
 expect(screen.getByRole('heading',{name:/Kosten nach Kategorien/})).toBeTruthy();
 expect(screen.getByRole('heading',{name:/Teuerste Verträge/})).toBeTruthy();
 expect(screen.getByText('Keine kommenden Beiträge für diese Aufteilung vorhanden.')).toBeTruthy();
});
it('zeigt eine klare Fehlermeldung und ermöglicht einen erneuten Versuch',async()=>{
 const fetcher=vi.fn(async()=>({ok:false,json:async()=>({error:'Verbindung fehlgeschlagen.'})}));vi.stubGlobal('fetch',fetcher);
 render(<InsightsPage {...props}/>);
 expect((await screen.findByRole('alert')).textContent).toContain('Verbindung fehlgeschlagen.');
 fireEvent.click(screen.getByRole('button',{name:'Erneut versuchen'}));
 expect(fetcher).toHaveBeenCalledTimes(2);
});

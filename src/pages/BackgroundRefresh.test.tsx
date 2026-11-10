import {afterEach,expect,it,vi} from 'vitest';
import {act,render,renderHook,screen,waitFor} from '@testing-library/react';
import {CostForecast} from '../components/dashboard/CostForecast';
import {usePaymentOverview} from '../lib/usePaymentOverview';
import type {Contract} from '../types/contracts';

afterEach(()=>vi.unstubAllGlobals());
it('behält die Prognose während einer Hintergrundaktualisierung im DOM',async()=>{
 let finish!:(value:unknown)=>void;
 const response={ok:true,json:async()=>({forecast:[],daily_forecast:[]})};
 const fetcher=vi.fn().mockResolvedValueOnce(response).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 vi.stubGlobal('fetch',fetcher);
 const props={contracts:[] as Contract[],today:'2026-11-10',loading:false,onOpen:vi.fn()};
 const view=render(<CostForecast {...props}/>);
 const existing=await screen.findByText('In den nächsten 12 Monaten sind keine Beiträge fällig.');
 view.rerender(<CostForecast {...props} contracts={[]}/>);
 expect(fetcher).toHaveBeenCalledTimes(2);
 expect(screen.queryByText('Kostenvorschau wird berechnet …')).toBeNull();
 expect(existing.isConnected).toBe(true);
 await act(async()=>finish(response));
 expect(existing.isConnected).toBe(true);
});

it('behält Zahlungsdaten ohne erneuten Ladezustand bei und übernimmt neue Daten',async()=>{
 let finish!:(value:unknown)=>void;
 const initial={upcoming:[],months:[],events:[]};
 const updated={...initial,today:'2026-11-11'};
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce({ok:true,json:async()=>initial}).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;})));
 const {result,rerender}=renderHook(({contracts})=>usePaymentOverview(contracts,false),{initialProps:{contracts:[] as Contract[]}});
 await waitFor(()=>expect(result.current.pending).toBe(false));
 expect(result.current.data).toEqual(initial);
 rerender({contracts:[]});
 expect(result.current.pending).toBe(false);
 expect(result.current.data).toEqual(initial);
 await act(async()=>finish({ok:true,json:async()=>updated}));
 expect(result.current.data).toEqual(updated);
});

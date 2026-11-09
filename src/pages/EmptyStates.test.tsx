import {afterEach,describe,expect,it,vi} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import {CostForecast} from '../components/dashboard/CostForecast';
import DashboardPage from './DashboardPage';
import InsightsPage from './InsightsPage';
import PaymentsPage from './PaymentsPage';

const props={contracts:[],today:'2026-11-09',loading:false,onOpen:vi.fn()};
const overview={today:props.today,months:[{month:'2026-11-01',amount_cents:0,monthly_cents:0}],events:[],upcoming:[],overdue:[],overdue_cents:0,warnings:[]};
afterEach(()=>vi.unstubAllGlobals());
function mockApi(){vi.stubGlobal('fetch',vi.fn(async(url:string)=>({ok:true,json:async()=>url==='/api/dashboard'?{forecast:[{month:'2026-11-01',amount_cents:0}],daily_forecast:[{day:props.today,amount_cents:0}]}:overview})));}

describe('Leerzustände',()=>{
 it('erklärt ausbleibende Beiträge in beiden Prognosezeiträumen',async()=>{
  mockApi();render(<CostForecast {...props}/>);
  expect(await screen.findByText('In den nächsten 12 Monaten sind keine Beiträge fällig.')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab',{name:'21 Tage'}));
  expect(screen.getByText('In den nächsten 21 Tagen sind keine Beiträge fällig.')).toBeTruthy();
 });
 it('kennzeichnet fehlende Kostenbasis im Dashboard',async()=>{
  mockApi();render(<DashboardPage {...props}/>);
  expect(screen.getAllByText('Noch keine laufenden Verträge als Berechnungsgrundlage')).toHaveLength(2);
  expect(await screen.findByText('Keine anstehenden Zahlungen.')).toBeTruthy();
 });
 it('erklärt leere Insights statt leerer Diagramme',()=>{
  render(<InsightsPage {...props}/>);
  expect(screen.getAllByText('Noch keine aktiven Verträge vorhanden.')).toHaveLength(2);
 });
 it('erklärt fehlende Zahlungsdaten in Prognose und Kennzahlen',async()=>{
  mockApi();render(<PaymentsPage {...props}/>);
  expect(await screen.findByText('Keine fälligen Beiträge oder rechnerischen Monatskosten für die nächsten 12 Monate vorhanden.')).toBeTruthy();
  expect(screen.getByText('Keine Vertragsdaten als Berechnungsgrundlage')).toBeTruthy();
 });
 it('zeigt einen Hinweis bei vollständig fehlenden Prognosemonaten',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({...overview,months:[]})})));
  render(<PaymentsPage {...props}/>);
  expect(await screen.findByText(/Keine Prognosedaten verfügbar/)).toBeTruthy();
 });
});

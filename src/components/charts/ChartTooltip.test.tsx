import {expect,it} from 'vitest';
import {render,screen} from '@testing-library/react';
import {ChartTooltip} from './ChartTooltip';
it('zeigt die Kategorie und ihren monatlichen Betrag ohne doppelte Monatsbeschriftung',()=>{
 render(<ChartTooltip active category payload={[{name:'Gesundheit',value:2900,payload:{name:'Gesundheit',fill:'#bda0ef'}}]}/>);
 expect(screen.getByText('Gesundheit')).toBeTruthy();
 expect(screen.getByText('Monatliche Kosten')).toBeTruthy();
 expect(screen.getByText(/29,00/)).toBeTruthy();
});
it('trennt Datum, Beschriftung und Betrag für mehrere Datenreihen',()=>{
 render(<ChartTooltip active label="2027-04-01" formatLabel={()=>'Apr. 27'} labels={{amount_cents:'Erwartete Abbuchungen',monthly_cents:'Rechnerische Monatskosten'}} payload={[{dataKey:'amount_cents',value:5698},{dataKey:'monthly_cents',value:2900}]}/>);
 expect(screen.getByText('Apr. 27')).toBeTruthy();
 expect(screen.getByText('Erwartete Abbuchungen')).toBeTruthy();
 expect(screen.getByText('Rechnerische Monatskosten')).toBeTruthy();
 expect(screen.getByText(/56,98/)).toBeTruthy();
});
it('zeigt ohne aktiven Datenpunkt keinen Tooltip',()=>{
 const {container}=render(<ChartTooltip active={false} payload={[{value:100}]}/>);
 expect(container.textContent).toBe('');
});

import {expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen} from '@testing-library/react';
import {AccountDropdown} from './AccountDropdown';

it('öffnet per Tastatur und schließt mit Escape, Außenklick und Tab-Verlassen',()=>{
 render(<><AccountDropdown username="emil" busy={false} error="" onLogout={vi.fn()}/><button>Außerhalb</button></>);
 const trigger=screen.getByRole('button',{name:'Account: emil'});
 expect(trigger.getAttribute('aria-expanded')).toBe('false');
 fireEvent.keyDown(trigger,{key:'ArrowDown'});
 const logout=screen.getByRole('menuitem',{name:'Abmelden'});
 expect(document.activeElement).toBe(logout);
 fireEvent.keyDown(logout,{key:'Escape'});
 expect(trigger.getAttribute('aria-expanded')).toBe('false');
 expect(document.activeElement).toBe(trigger);
 fireEvent.click(trigger);fireEvent.pointerDown(screen.getByText('Außerhalb'));
 expect(trigger.getAttribute('aria-expanded')).toBe('false');
 fireEvent.click(trigger);act(()=>screen.getByText('Außerhalb').focus());
 expect(trigger.getAttribute('aria-expanded')).toBe('false');
});

it('verhindert doppelte Abmeldung und zeigt einen Fehler mit erneuter Abmeldemöglichkeit',()=>{
 const action=vi.fn();
 const {rerender}=render(<AccountDropdown username="emil" busy error="" onLogout={action}/>);
 fireEvent.click(screen.getByRole('button',{name:'Account: emil'}));
 fireEvent.click(screen.getByRole('menuitem'));expect(action).not.toHaveBeenCalled();
 rerender(<AccountDropdown username="emil" busy={false} error="Abmelden fehlgeschlagen." onLogout={action}/>);
 expect(screen.getByRole('alert').textContent).toContain('Abmelden fehlgeschlagen.');
 fireEvent.click(screen.getByRole('menuitem',{name:'Abmelden'}));expect(action).toHaveBeenCalledOnce();
});

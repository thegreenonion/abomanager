import {afterEach} from 'vitest';
import {cleanup} from '@testing-library/react';
afterEach(cleanup);
HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
class TestPointerEvent extends MouseEvent {pointerId:number;constructor(type:string,init:PointerEventInit={}){super(type,init);this.pointerId=init.pointerId??1;}}
window.PointerEvent=TestPointerEvent as typeof PointerEvent;

import {useEffect,useRef,type ReactNode,type PointerEvent} from 'react';
export function Modal({open,label,busy=false,onClose,children}:{open:boolean;label:string;busy?:boolean;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null),outside=useRef<number|null>(null);
 useEffect(()=>{const dialog=ref.current;if(open&&!dialog?.open)dialog?.showModal();else if(!open&&dialog?.open)dialog.close();return ()=>{if(dialog?.open)dialog.close();};},[open]);
 const isOutside=(event:PointerEvent<HTMLDialogElement>)=>{const r=event.currentTarget.getBoundingClientRect();return event.target===event.currentTarget&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom);};
 return <dialog ref={ref} aria-label={label} onCancel={e=>{e.preventDefault();if(!busy)onClose();}} onPointerDown={e=>{outside.current=e.button===0&&isOutside(e)?e.pointerId:null;}} onPointerUp={e=>{const started=outside.current===e.pointerId;outside.current=null;if(started&&isOutside(e)&&!busy)onClose();}} onPointerCancel={()=>{outside.current=null;}}>{children}</dialog>;
}

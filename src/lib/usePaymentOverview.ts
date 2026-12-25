import {useEffect,useRef,useState} from 'react';
import type {Contract} from '../types/contracts';
import type {PaymentOverview} from '../types/payments';
export function usePaymentOverview(contracts:Contract[],loading:boolean){
 const loaded=useRef(false);
 const [data,setData]=useState<PaymentOverview|null>(null),[error,setError]=useState(''),[pending,setPending]=useState(true),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(loading)return;
  const controller=new AbortController();setPending(!loaded.current);setError('');
  void(async()=>{try{const response=await fetch('/api/payments/overview',{signal:controller.signal});const body=await response.json();if(!response.ok)throw new Error(body.error||'Die Zahlungsübersicht konnte nicht geladen werden.');if(!controller.signal.aborted){loaded.current=true;setData(body);}}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Die Zahlungsübersicht konnte nicht geladen werden.');}finally{if(!controller.signal.aborted)setPending(false);}})();
  return ()=>controller.abort();
 },[contracts,loading,attempt]);
 return {data,error,pending,retry:()=>setAttempt(v=>v+1)};
}

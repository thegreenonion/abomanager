import {Worker} from 'node:worker_threads';
import {PDF_IMPORT_LIMITS,type ContractExtraction} from '../../shared/contract-import.ts';
import {ImportError} from './errors.ts';
export function analyzePdf(buffer:Uint8Array,signal?:AbortSignal,timeout:number=PDF_IMPORT_LIMITS.timeout):Promise<ContractExtraction>{
 if(signal?.aborted)return Promise.reject(new ImportError('ABORTED','Die PDF-Auswertung wurde abgebrochen.',499));
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./pdf-worker.ts',import.meta.url),{workerData:buffer,execArgv:[],resourceLimits:{maxOldGenerationSizeMb:192}});
  let finished=false;
  const finish=(error?:Error,result?:ContractExtraction)=>{if(finished)return;finished=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);void worker.terminate();if(error)reject(error);else resolve(result!);};
  const abort=()=>finish(new ImportError('ABORTED','Die PDF-Auswertung wurde abgebrochen.',499));
  const timer=setTimeout(()=>finish(new ImportError('TIMEOUT','Die PDF-Auswertung hat länger als 30 Sekunden gedauert. Bitte einen kürzeren Auszug hochladen oder erneut versuchen.',408)),timeout);
  signal?.addEventListener('abort',abort,{once:true});
  worker.once('message',(message)=>message.error?finish(new ImportError(message.error.code,message.error.message,message.error.status)):finish(undefined,message.result));
  worker.once('error',()=>finish(new ImportError('PROCESSING_FAILED','Die PDF konnte nicht ausgewertet werden. Bitte erneut versuchen oder den Vertrag manuell anlegen.',503)));
  worker.once('exit',()=>{if(!finished)finish(new ImportError('PROCESSING_FAILED','Die PDF-Auswertung wurde unerwartet beendet. Bitte erneut versuchen.',503));});
 });
}

import {useEffect,useRef,useState,type ChangeEvent} from 'react';
import {FileUp,LoaderCircle,X} from 'lucide-react';
import {PDF_IMPORT_LIMITS,type ContractExtraction} from '../../../shared/contract-import';
import {Modal} from './Modal';

export function PdfImportDialog({onClose,onExtracted}:{onClose:()=>void;onExtracted:(data:ContractExtraction)=>void}){
 const [file,setFile]=useState<File|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[dragging,setDragging]=useState(false);
 const controller=useRef<AbortController|null>(null),sequence=useRef(0);
 useEffect(()=>()=>{sequence.current++;controller.current?.abort();},[]);
 function close(){sequence.current++;controller.current?.abort();onClose();}
 function select(files:FileList|null){
  sequence.current++;controller.current?.abort();setLoading(false);setError('');setFile(null);
  if(!files?.length)return;
  if(files.length!==1){setError('Bitte genau eine PDF-Datei auswählen.');return;}
  const next=files[0];
  if(!/\.pdf$/i.test(next.name)){setError('Bitte eine Datei im PDF-Format auswählen.');return;}
  if(next.size>PDF_IMPORT_LIMITS.bytes){setError('Die PDF darf höchstens 10 MB groß sein.');return;}
  setFile(next);
 }
 async function analyze(){
  if(!file||loading)return;
  const current=++sequence.current,abort=new AbortController();controller.current=abort;setLoading(true);setError('');
  const data=new FormData();data.append('document',file);
  try{const response=await fetch('/api/contract-imports/extract',{method:'POST',body:data,signal:abort.signal});const body=await response.json();if(!response.ok)throw new Error(body.error||'Die PDF konnte nicht ausgewertet werden.');if(!abort.signal.aborted&&current===sequence.current){setFile(null);onExtracted(body);}}
  catch(e){if(!abort.signal.aborted&&current===sequence.current)setError(e instanceof Error?e.message:'Die PDF konnte nicht ausgewertet werden. Bitte erneut versuchen.');}
  finally{if(current===sequence.current)setLoading(false);}
 }
 return <Modal open label="PDF importieren" onClose={close}><div className="modal-title"><h2>PDF importieren</h2><button type="button" aria-label="Schließen" onClick={close}><X/></button></div><p className="form-description">Vertragsdaten aus einer Rechnung oder einem Vertrag auslesen und anschließend prüfen.</p>
  <div className={'pdf-dropzone '+(dragging?'dragging':'')} onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);select(e.dataTransfer.files);}}><FileUp size={32}/><label htmlFor="pdf-upload">{file?file.name:'PDF auswählen oder hier ablegen'}</label><input id="pdf-upload" type="file" accept=".pdf,application/pdf" onChange={(e:ChangeEvent<HTMLInputElement>)=>{select(e.target.files);e.target.value='';}}/><span>Text-PDF · maximal 10 MB und 50 Seiten</span></div>
  <p className="import-privacy">Vollständig lokal, ohne KI-Dienst. Die PDF wird nur ausgelesen und nicht gespeichert. Eingescannte PDFs werden noch nicht unterstützt.</p>
  {loading&&<p className="import-progress" role="status"><LoaderCircle size={17}/>PDF wird lokal ausgewertet …</p>}{error&&<p className="form-error" role="alert">{error}</p>}
  <div className="modal-actions"><button type="button" onClick={close}>{loading?'Auswertung abbrechen':'Abbrechen'}</button><button className="primary" disabled={!file||loading} onClick={()=>void analyze()}>{loading?'Wird ausgewertet …':'PDF auslesen'}</button></div>
 </Modal>;
}

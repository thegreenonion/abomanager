import {parentPort,workerData} from 'node:worker_threads';
import {getDocument,PasswordResponses} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {extractContract} from './extract-contract.ts';
import {PDF_IMPORT_LIMITS,type TextPage} from '../../shared/contract-import.ts';
import {ImportError} from './errors.ts';

async function read(){
 const task=getDocument({data:new Uint8Array(workerData),useSystemFonts:false,disableFontFace:true,useWorkerFetch:false,stopAtErrors:true,verbosity:0});
 try{
  const pdf=await task.promise;
  if(pdf.numPages>PDF_IMPORT_LIMITS.pages)throw new ImportError('TOO_MANY_PAGES','Die PDF darf höchstens 50 Seiten enthalten.',413);
  const pages:TextPage[]=[],empty:number[]=[];let characters=0;
  for(let pageNumber=1;pageNumber<=pdf.numPages;pageNumber++){
   const page=await pdf.getPage(pageNumber),content=await page.getTextContent();
   const parts=content.items.filter((item):item is Extract<typeof item,{str:string}>=>'str' in item&&!!item.str.trim()).map(item=>({text:item.str,x:item.transform[4],y:item.transform[5],width:item.width,height:Math.max(Math.abs(item.transform[3]),item.height,1)}));
   parts.sort((a,b)=>Math.abs(a.y-b.y)>Math.min(a.height,b.height)*.35?b.y-a.y:a.x-b.x);
   const lines:string[]=[];let line='',last:typeof parts[number]|undefined;
   for(const item of parts){
    if(last&&Math.abs(last.y-item.y)>Math.min(last.height,item.height)*.35){lines.push(line);line='';last=undefined;}
    const gap=last?item.x-(last.x+last.width):0;
    line+=(last&&gap>Math.min(last.height,item.height)*.12?' ':'')+item.text;last=item;
   }
   if(line)lines.push(line);
   const length=lines.join('').replace(/\s/g,'').length;characters+=length;
   if(characters>PDF_IMPORT_LIMITS.textCharacters)throw new ImportError('TOO_MUCH_TEXT','Die PDF enthält zu viel Text. Bitte einen kürzeren Vertragsauszug hochladen.',413);
   if(length<20)empty.push(pageNumber);
   pages.push({page:pageNumber,lines});page.cleanup();
  }
  if(characters<20)throw new ImportError('NO_TEXT','Die PDF enthält keinen ausreichend lesbaren Text. Gescannte PDFs werden noch nicht unterstützt. Bitte eine Text-PDF hochladen.');
  const result=extractContract(pages);
  if(empty.length)result.warnings.unshift(`Seiten ${empty.join(', ')} enthalten keinen ausreichend auswertbaren Text und wurden nicht inhaltlich erkannt. Bildseiten benötigen OCR, die noch nicht unterstützt wird.`);
  return result;
 }catch(error){
  if(error instanceof ImportError)throw error;
  if(error&&typeof error==='object'&&'code' in error&&(error.code===PasswordResponses.NEED_PASSWORD||error.code===PasswordResponses.INCORRECT_PASSWORD))throw new ImportError('PASSWORD_REQUIRED','Die PDF ist passwortgeschützt. Bitte eine ungeschützte Kopie hochladen.');
  throw new ImportError('INVALID_PDF','Die PDF ist beschädigt oder kann nicht gelesen werden. Bitte eine andere PDF-Datei hochladen.');
 }finally{await task.destroy();}
}
void read().then(result=>parentPort?.postMessage({result})).catch(error=>parentPort?.postMessage({error:{code:error.code??'INVALID_PDF',message:error.message,status:error.status??422}}));

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import express from 'express';
import {contractImportRouter} from './imports/router.ts';
import {textPdf} from './imports/pdf-fixture.ts';
import {PDF_IMPORT_LIMITS} from '../shared/contract-import.ts';
test('PDF-Analyse: Multipart, Dateigrenzen, konkrete Fehler und erfolgreiche Antwort ohne Datenbank',async()=>{
 const app=express();app.use('/api/contract-imports',contractImportRouter);
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const address=server.address();assert(address&&typeof address!=='string');const url=`http://127.0.0.1:${address.port}/api/contract-imports/extract`;
 const upload=async(bytes:Uint8Array,name='test.pdf',field='document',twice=false)=>{
  const data=new FormData();data.append(field,new Blob([new Uint8Array(bytes).buffer],{type:'application/pdf'}),name);if(twice)data.append(field,new Blob([new Uint8Array(bytes).buffer]),name);
  return fetch(url,{method:'POST',body:data});
 };
 try{
  const pdf=textPdf([['Vertrag','Anbieter: Beispiel GmbH','Tarif: Beispiel Pro','Monatlich brutto: 19,99 EUR']]);
  const good=await upload(pdf);assert.equal(good.status,200);assert.equal(good.headers.get('cache-control'),'no-store');
  const result=await good.json();assert.equal(result.draft.provider,'Beispiel GmbH');assert.equal(result.draft.price_cents,1999);assert.equal(result.fields.notice_period.status,'missing');
  const missing=await fetch(url,{method:'POST'});assert.equal(missing.status,400);assert.equal((await missing.json()).code,'FILE_REQUIRED');
  for(const [data,name,field,twice,status,code] of [
   [pdf,'test.txt','document',false,415,'PDF_ONLY'],
   [new TextEncoder().encode('not pdf'),'test.pdf','document',false,415,'PDF_ONLY'],
   [pdf,'test.pdf','wrong',false,400,'INVALID_UPLOAD'],
   [pdf,'test.pdf','document',true,400,'INVALID_UPLOAD'],
   [new Uint8Array(PDF_IMPORT_LIMITS.bytes+1),'large.pdf','document',false,413,'FILE_TOO_LARGE'],
   [textPdf(Array.from({length:51},()=>['Text'])),'test.pdf','document',false,413,'TOO_MANY_PAGES'],
   [textPdf([[]]),'test.pdf','document',false,422,'NO_TEXT'],
   [textPdf([['Geheim']],true),'test.pdf','document',false,422,'PASSWORD_REQUIRED'],
   [new TextEncoder().encode('%PDF-defekt'),'test.pdf','document',false,422,'INVALID_PDF'],
  ] as const){const response=await upload(data,name,field,twice);assert.equal(response.status,status,code);assert.equal((await response.json()).code,code);}
 }finally{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});

import 'dotenv/config';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import pg from 'pg';
import {todayBerlin,addDays,addMonths} from './dates.ts';
import {textPdf} from './imports/pdf-fixture.ts';

test('Vertragsbearbeitung: Persistenz, Validierung und unbekannte IDs',async()=>{
 const database=`abomanager_test_${Date.now()}`;
 const admin=new pg.Client({connectionString:process.env.DATABASE_URL});
 await admin.connect();
 let api:ReturnType<typeof spawn>|undefined;
 try{
  await admin.query(`CREATE DATABASE ${database}`);
  const url=new URL(process.env.DATABASE_URL!);url.pathname='/'+database;
  const client=new pg.Client({connectionString:url.toString()});
  await client.connect();
  try{await client.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));}finally{await client.end();}
  const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
  const address=socket.address();assert(address&&typeof address!=='string');const port=address.port;
  await new Promise<void>(resolve=>socket.close(()=>resolve()));
  api=spawn(process.execPath,['server/index.ts'],{env:{...process.env,DATABASE_URL:url.toString(),PORT:String(port)},stdio:['ignore','pipe','pipe'],windowsHide:true});
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('API-Start hat zu lange gedauert.')),10000);
   api!.once('error',e=>{clearTimeout(timer);reject(e);});
   api!.once('exit',code=>{clearTimeout(timer);reject(new Error(`API beendet: ${code}`));});
   api!.stdout!.once('data',()=>{clearTimeout(timer);resolve();});
  });
  const base=`http://127.0.0.1:${port}/api/contracts`;
  const original={name:'Testvertrag',provider:'Testanbieter',price_cents:3590,billing_interval:'yearly',category:'Software',start_date:'2024-01-31',end_date:'2028-01-31',notice_period:1,notice_unit:'months',renewal_rule:'yearly'};
  const request=(method:string,path:string,body:unknown)=>fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const created=await request('POST','',original);assert.equal(created.status,201);
  const {id}=await created.json();
  const updated={...original,name:'Bearbeiteter Vertrag',provider:'Neuer Anbieter',price_cents:1299,billing_interval:'quarterly',category:'Sonstiges',start_date:'2024-02-29',end_date:'2028-02-29',notice_period:2,notice_unit:'weeks',renewal_rule:'monthly'};
  assert.equal((await request('PUT','/'+id,updated)).status,200);
  async function read(){const response=await fetch(base);assert.equal(response.status,200);return (await response.json()).contracts;}
  let rows=await read();assert.equal(rows.length,1);assert.equal(rows[0].id,id);
  for(const [key,value] of Object.entries(updated))assert.equal(rows[0][key],value,key);
  assert.equal((await request('PUT','/'+id,{...updated,price_cents:12.5})).status,400);
  for(const method of ['POST','PUT']){
   const path=method==='POST'?'':'/'+id;
   for(const invalid of [{price_cents:0},{price_cents:-1},{notice_period:0},{notice_period:-1},{notice_period:1.5}]){
    const rejected=await request(method,path,{...updated,...invalid});
    assert.equal(rejected.status,400,JSON.stringify({method,invalid}));
    assert.ok((await rejected.json()).details.length>0);
   }
  }
  assert.equal((await request('PUT','/'+id,{...updated,end_date:'2023-01-01'})).status,400);
  assert.equal((await request('PUT','/invalid',updated)).status,400);
  assert.equal((await request('PUT','/00000000-0000-4000-8000-000000000000',updated)).status,404);
  rows=await read();assert.equal(rows.length,1);assert.equal(rows[0].price_cents,1299);assert.equal(rows[0].end_date,'2028-02-29');
  const dashboard=await fetch(`http://127.0.0.1:${port}/api/dashboard`);
  assert.equal(dashboard.status,200);
  const {forecast}=await dashboard.json();
  assert.equal(forecast.length,12);
  assert.ok(forecast.every((point:{amount_cents:number})=>Number.isInteger(point.amount_cents)&&point.amount_cents>=0));
  assert.ok(forecast.some((point:{amount_cents:number})=>point.amount_cents===1299));
  const start=addDays(todayBerlin(),2);
  const synopsis={...original,name:'Synopsis Pro',price_cents:1000000,start_date:start,end_date:addMonths(start,1),renewal_rule:'monthly'};
  const scheduled=await request('POST','',synopsis);assert.equal(scheduled.status,201);
  const scheduledId=(await scheduled.json()).id;
  rows=await read();assert.equal(rows.length,2);
  const saved=rows.find((row:{id:string})=>row.id===scheduledId);
  assert.ok(saved,'Zukünftiger Vertrag muss nach dem Speichern sichtbar und bearbeitbar sein');
  assert.equal(saved.start_date,start);assert.equal(saved.price_cents,1000000);
  const nextForecast=(await (await fetch(`http://127.0.0.1:${port}/api/dashboard`)).json()).forecast;
  assert.equal(nextForecast.reduce((sum:number,point:{amount_cents:number},index:number)=>sum+point.amount_cents-forecast[index].amount_cents,0),1000000);
  assert.equal((await request('PUT','/'+id,{...updated,reminder_days:[0]})).status,400);
  assert.equal((await request('POST','',{...updated,reminder_days:[366]})).status,400);
  assert.equal((await request('PUT','/'+id,{...updated,reminder_days:[21,5,21]})).status,200);
  await read();rows=await read();
  const reminderContract=rows.find((row:{id:string})=>row.id===id);
  assert.deepEqual(reminderContract.reminder_days,[21,5]);
  const inspection=new pg.Client({connectionString:url.toString()});await inspection.connect();
  try{
   let records=await inspection.query("SELECT offset_days,deadline_date::text AS cutoff,(remind_at AT TIME ZONE 'Europe/Berlin')::date::text AS remind_on FROM reminders WHERE contract_id=$1 ORDER BY offset_days DESC",[id]);
   assert.equal(records.rowCount,2,'Wiederholte Abrufe dürfen keine doppelten Erinnerungen anlegen');
   for(const record of records.rows){assert.equal(record.cutoff,reminderContract.cancellation_deadline);assert.equal(record.remind_on,addDays(record.cutoff,-record.offset_days));}
   const changed={...updated,end_date:'2028-03-29',notice_period:3,reminder_days:[10]};
   assert.equal((await request('PUT','/'+id,changed)).status,200);
   records=await inspection.query('SELECT offset_days,deadline_date::text AS cutoff FROM reminders WHERE contract_id=$1',[id]);
   assert.equal(records.rowCount,1);assert.equal(records.rows[0].offset_days,10);assert.equal(records.rows[0].cutoff,'2028-03-08');
   assert.equal((await request('PUT','/'+id,{...changed,reminder_days:[]})).status,200);
   assert.equal((await inspection.query('SELECT 1 FROM reminders WHERE contract_id=$1',[id])).rowCount,0);
   const emptyDetails=await fetch(base+'/'+scheduledId);
   assert.equal(emptyDetails.status,200);
   const empty=await emptyDetails.json();assert.equal(empty.statistics.paid_total_cents,0);assert.equal(empty.payments.length,0);assert.equal(empty.statistics.annual_share_percent,null);
   assert.equal((await fetch(base+'/invalid')).status,400);
   assert.equal((await fetch(base+'/00000000-0000-4000-8000-000000000000')).status,404);
   await inspection.query("INSERT INTO payments(contract_id,amount_cents,due_date,paid_at,period_start_date,booking_kind) VALUES($1,1000,$3,now()-interval '1 day',$3,'partial'),($1,2000,$3,now()-interval '35 days',$3,'partial'),($1,500,$3,NULL,$3,'partial'),($1,9000,$3,now()+interval '1 month',$3,'partial'),($2,4000,$3,now()-interval '1 day',$4,'full')",[id,scheduledId,todayBerlin(),start]);
   const detailResponse=await fetch(base+'/'+id);assert.equal(detailResponse.status,200);
   const detail=await detailResponse.json();
   assert.equal(detail.contract.id,id);assert.equal(detail.contract.name,updated.name);
   assert.equal(detail.statistics.paid_total_cents,3000);assert.equal(detail.statistics.paid_count,2);assert.equal(detail.statistics.average_payment_cents,1500);
   assert.equal(detail.statistics.open_due_cents,9500);assert.equal(detail.statistics.open_due_count,2);
   assert.equal(detail.statistics.annual_cost_cents,5196);assert.equal(detail.statistics.annual_share_percent,100);assert.equal(detail.statistics.annual_rank,1);
   assert.equal(detail.history.length,12);assert.equal(detail.history.reduce((sum:number,point:{amount_cents:number})=>sum+point.amount_cents,0),3000);
   assert.equal(detail.payments.length,2);
   const overviewResponse=await fetch(`http://127.0.0.1:${port}/api/payments/overview`);
   assert.equal(overviewResponse.status,200);
   const overview=await overviewResponse.json();
   assert.equal(overview.months.length,12);
   assert.ok(!overview.events.some((event:{contract_id:string;kind:string})=>event.contract_id===scheduledId&&event.kind==='forecast'),'Early payment settles the initial period');
   assert.equal(overview.events.filter((event:{kind:string})=>event.kind==='paid').length,3);
   assert.ok(overview.events.every((event:{day:string})=>event.day>=todayBerlin()));
   const dashboardAfter=await (await fetch(`http://127.0.0.1:${port}/api/dashboard`)).json();
   assert.deepEqual(dashboardAfter.forecast,overview.months);
   assert.deepEqual(dashboardAfter.upcoming,overview.upcoming);
   assert.equal((await request('PUT','/'+id,{...changed,billing_day:0})).status,400);
   assert.equal((await request('POST','',{...original,notice_rule:'month_day',notice_day:null})).status,400);
   assert.equal((await request('PUT','/'+id,{...changed,billing_day:1,notice_rule:'month_day',notice_day:10})).status,200);
   const rules=(await (await fetch(base+'/'+id)).json()).contract;
   assert.equal(rules.billing_day,1);assert.equal(rules.notice_rule,'month_day');assert.equal(rules.notice_day,10);
   assert.equal((await request('PUT','/'+id,{...changed,billing_day:null,notice_rule:'relative',notice_day:null})).status,200);
   const reset=(await (await fetch(base+'/'+id)).json()).contract;assert.equal(reset.billing_day,null);assert.equal(reset.notice_rule,'relative');
   assert.equal((await request('POST','',{...original,end_date:original.start_date})).status,400);
   await inspection.query("INSERT INTO payments(contract_id,amount_cents,due_date,period_start_date,external_reference) VALUES($1,100,$2,$3,'unique-bank-reference')",[scheduledId,addDays(start,1),addMonths(start,12)]);
   await assert.rejects(inspection.query("INSERT INTO payments(contract_id,amount_cents,due_date,period_start_date,external_reference) VALUES($1,100,$2,$3,'unique-bank-reference')",[scheduledId,addDays(start,1),addMonths(start,12)]),(error:any)=>error.code==='23505');
   await assert.rejects(inspection.query("INSERT INTO payments(contract_id,amount_cents,due_date,period_start_date) VALUES($1,100,$2,$3)",[scheduledId,addDays(start,1),addMonths(start,12)]),(error:any)=>error.code==='23505');
   await inspection.query("UPDATE contracts SET status='cancelled' WHERE id=$1",[scheduledId]);
   await inspection.query('INSERT INTO payments(contract_id,amount_cents,due_date,period_start_date) VALUES($1,777,$2,$2)',[scheduledId,addDays(todayBerlin(),-2)]);
   const cancelledOverview=await (await fetch(`http://127.0.0.1:${port}/api/payments/overview`)).json();
   assert.ok(cancelledOverview.overdue.some((e:{contract_id:string;amount_cents:number})=>e.contract_id===scheduledId&&e.amount_cents===777));
   assert.ok(cancelledOverview.events.some((e:{contract_id:string;kind:string})=>e.contract_id===scheduledId&&e.kind==='recorded'));
   await assert.rejects(inspection.query('INSERT INTO payments(contract_id,amount_cents,due_date) VALUES($1,100,$2)',[id,start]),(error:any)=>error.code==='23514');
   const expired={...original,name:'Ended',billing_interval:'monthly',renewal_rule:'none',start_date:'2020-01-01',end_date:'2020-02-01'};
   const expiredResponse=await request('POST','',expired);assert.equal(expiredResponse.status,201);
   const expiredId=(await expiredResponse.json()).id;
   const expiredDetails=await (await fetch(base+'/'+expiredId)).json();assert.equal(expiredDetails.statistics.active_days,31);
   assert.equal(expiredDetails.contract.next_payment,null);
   const counts=async()=> (await inspection.query('SELECT (SELECT count(*)::int FROM contracts) AS contracts,(SELECT count(*)::int FROM payments) AS payments')).rows[0];
   const beforeImport=await counts();
   const pdf=textPdf([['Vertrag','Anbieter: Import GmbH','Tarif: Import Pro','Vertragsbeginn: 01.01.2026','Vertragsende: 01.01.2028','Monatlich brutto: 19,99 EUR','Notice period: 14 days','No automatic renewal']]);
   const multipart=new FormData();multipart.append('document',new Blob([new Uint8Array(pdf).buffer],{type:'application/pdf'}),'import.pdf');
   const extractionResponse=await fetch(`http://127.0.0.1:${port}/api/contract-imports/extract`,{method:'POST',body:multipart});assert.equal(extractionResponse.status,200);
   const extraction=await extractionResponse.json();assert.equal(extraction.draft.price_cents,1999);
   assert.deepEqual(await counts(),beforeImport,'Analyzing a PDF must not persist any contracts or payments');
   const approved={...extraction.draft,provider:'Manually corrected',price_cents:2299,reminder_days:[30,14,7]};
   const approvedResponse=await request('POST','',approved);assert.equal(approvedResponse.status,201,JSON.stringify(await approvedResponse.clone().json()));
   const approvedId=(await approvedResponse.json()).id;
   const imported=(await (await fetch(base+'/'+approvedId)).json()).contract;assert.equal(imported.provider,'Manually corrected');assert.equal(imported.price_cents,2299);
   const afterImport=await counts();assert.equal(afterImport.contracts,beforeImport.contracts+1);assert.equal(afterImport.payments,beforeImport.payments);

  }finally{await inspection.end();}
 }finally{
  if(api&&api.exitCode===null){const ended=once(api,'exit');api.kill();await ended;}
  await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
  await admin.end();
 }
});

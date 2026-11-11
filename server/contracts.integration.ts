import 'dotenv/config';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import pg from 'pg';
import {databaseUrl} from './db-config.ts';
import type {PoolClient} from 'pg';
import {todayBerlin,addDays,addMonths} from './dates.ts';
import {syncContractEnds} from './contract-lifecycle.ts';
import {cancellationInfo} from './reminders.ts';
import {hashPassword,verifyPassword} from './auth.ts';
import {syncDuePayments} from './payment-sync.ts';

test('Vertragsbearbeitung: Persistenz, Validierung und unbekannte IDs',async()=>{
 const database=`abomanager_test_${Date.now()}`;
 const admin=new pg.Client({connectionString:databaseUrl()});
 await admin.connect();
 let api:ReturnType<typeof spawn>|undefined;
 try{
  await admin.query(`CREATE DATABASE ${database}`);
  const url=new URL(databaseUrl());url.pathname='/'+database;
  const client=new pg.Client({connectionString:url.toString()});
  await client.connect();
  try{
   const schema=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
   await client.query(schema);
   await client.query("ALTER TABLE contracts ALTER COLUMN user_id SET DEFAULT '00000000-0000-4000-8000-000000000001'");
   await client.query("UPDATE users SET password_hash=$1 WHERE username='bestand'",[await hashPassword('test-password-123')]);
   // Simulate an old installation, including split payments and a missing paid_at.
   await client.query("ALTER TABLE payments ADD COLUMN due_date date; ALTER TABLE payments ADD COLUMN booking_kind text DEFAULT 'full'; ALTER TABLE payments ADD COLUMN is_example boolean DEFAULT false; ALTER TABLE payments ALTER COLUMN paid_at DROP NOT NULL; ALTER TABLE payments ALTER COLUMN period_start_date DROP NOT NULL; ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_require_period");
   const legacyId=(await client.query("INSERT INTO contracts(name,provider,price_cents,billing_interval) VALUES('Legacy','Legacy',2900,'monthly') RETURNING id")).rows[0].id;
   await client.query("INSERT INTO payments(contract_id,amount_cents,due_date,paid_at,period_start_date,booking_kind,is_example) VALUES($1,1000,'2024-02-29','2024-03-02T10:00:00Z','2024-02-29','partial',true),($1,1900,'2024-02-29',NULL,NULL,'partial',false),($1,2900,'2099-01-01',NULL,'2099-01-01','full',false)",[legacyId]);
   const originalRows=(await client.query('SELECT id,contract_id,amount_cents,paid_at FROM payments ORDER BY id')).rows;
   await client.query(schema);
   const migrated=(await client.query("SELECT id,contract_id,amount_cents,paid_at,period_start_date::text FROM payments ORDER BY id")).rows;
   assert.equal(migrated.length,3);
   for(let i=0;i<migrated.length;i++){
    assert.equal(migrated[i].id,originalRows[i].id);assert.equal(migrated[i].contract_id,originalRows[i].contract_id);assert.equal(migrated[i].amount_cents,originalRows[i].amount_cents);
    assert.ok(migrated[i].paid_at);assert.ok(migrated[i].period_start_date);
    if(originalRows[i].paid_at)assert.equal(migrated[i].paid_at.toISOString(),originalRows[i].paid_at.toISOString());
   }
   assert.equal(migrated.find(p=>p.amount_cents===1900).paid_at.toISOString(),'2024-02-28T23:00:00.000Z');
   const columns=(await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='payments'")).rows.map(r=>r.column_name);
   for(const removed of ['due_date','booking_kind','is_example','external_reference'])assert.ok(!columns.includes(removed));
   await client.query(schema);
   assert.deepEqual((await client.query('SELECT id,contract_id,amount_cents,paid_at,period_start_date::text FROM payments ORDER BY id')).rows,migrated,'Migration must be repeatable without changing payments');
   // Reject invalid direct database writes, independently of the API validation.
   for(const invalid of ["price_cents=0","price_cents=100000001","name='   '","provider=repeat('x',101)","category=repeat('x',81)","reminder_days=ARRAY[0]","reminder_days=ARRAY[366]","reminder_days=ARRAY[NULL]::int[]","reminder_days=ARRAY[1,2,3,4,5,6,7,8,9,10,11]"]){
    await assert.rejects(client.query(`UPDATE contracts SET ${invalid} WHERE id=$1`,[legacyId]),(error:any)=>error.code==='23514');
   }
   await client.query("INSERT INTO contract_terms(contract_id,start_date,end_date,notice_period,notice_unit,renewal_rule) VALUES($1,'2024-01-01','2024-02-01',14,'days','monthly')",[legacyId]);
   for(const invalid of ["end_date=start_date","start_date='1899-01-01'","end_date='2201-01-01'","notice_period=366","notice_period=0","notice_rule='month_day',notice_day=NULL"]){
    await assert.rejects(client.query(`UPDATE contract_terms SET ${invalid} WHERE contract_id=$1`,[legacyId]),(error:any)=>error.code==='23514');
   }
   // An installation with real references must never silently lose those values.
   await client.query('ALTER TABLE payments ADD COLUMN external_reference text');
   await client.query("UPDATE payments SET external_reference='keep-me' WHERE id=$1",[migrated[0].id]);
   await assert.rejects(client.query(schema),/Externe Zahlungsreferenzen vorhanden/);
   assert.equal((await client.query('SELECT external_reference FROM payments WHERE id=$1',[migrated[0].id])).rows[0].external_reference,'keep-me');
   await client.query('UPDATE payments SET external_reference=NULL');
   await client.query(schema);
   const indexes=(await client.query("SELECT indexname FROM pg_indexes WHERE schemaname='public'")).rows.map(r=>r.indexname);
   for(const removed of ['payments_contract_idx','reminders_contract_idx','payments_reference_idx'])assert.ok(!indexes.includes(removed));
   assert.ok(indexes.includes('payments_history_idx'));assert.ok(indexes.includes('payments_period_idx'));assert.ok(indexes.includes('reminders_schedule_idx'));
   await client.query('DELETE FROM contracts WHERE id=$1',[legacyId]);
  }finally{await client.end();}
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
  for(const endpoint of ['/contracts','/dashboard','/payments/overview','/archive'])assert.equal((await fetch(`http://127.0.0.1:${port}/api`+endpoint)).status,401);
  const failedLogin=await fetch(`http://127.0.0.1:${port}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'bestand',password:'wrong'})});assert.equal(failedLogin.status,401);
  const login=await fetch(`http://127.0.0.1:${port}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'bestand',password:'test-password-123'})});
  assert.equal(login.status,200);
  assert.match(login.headers.get('set-cookie')!,/HttpOnly/i);assert.match(login.headers.get('set-cookie')!,/SameSite=Lax/i);
  const cookie=login.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await fetch(`http://127.0.0.1:${port}/api/auth/logout`,{method:'POST',headers:{Cookie:cookie,Origin:'https://foreign.invalid'}})).status,403);
  const authenticatedFetch=(input:string,options:RequestInit={})=>fetch(input,{...options,headers:{...options.headers,Cookie:cookie}});
  // Exercise the actual Vite proxy options: browser Origin must survive the proxy.
  const {createServer:createViteServer}=await import('vite');
  const {default:viteConfig}=await import('../vite.config.ts');
  const proxyOptions=viteConfig.server!.proxy!['/api'];
  assert.ok(proxyOptions&&typeof proxyOptions!=='string');
  const proxy=await createViteServer({configFile:false,logLevel:'silent',cacheDir:'node_modules/.vite-auth-test',optimizeDeps:{noDiscovery:true,include:[]},server:{host:'127.0.0.1',port:0,proxy:{'/api':{...proxyOptions,target:`http://127.0.0.1:${port}`}}}});
  try{
   await proxy.listen();const address=proxy.httpServer!.address();assert.ok(address&&typeof address!=='string');
   const origin=`http://127.0.0.1:${address.port}`;
   const response=await fetch(origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({username:'bestand',password:'test-password-123'})});
   assert.equal(response.status,200,'Same-origin login through Vite must succeed');
   const foreign=await fetch(origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://foreign.invalid'},body:JSON.stringify({username:'bestand',password:'test-password-123'})});
   assert.equal(foreign.status,403,'The proxy must still reject foreign origins');
  }finally{await proxy.close();}
  const original={name:'Testvertrag',provider:'Testanbieter',price_cents:3590,billing_interval:'yearly',category:'Software',start_date:'2024-01-31',end_date:'2028-01-31',notice_period:1,notice_unit:'months',renewal_rule:'yearly'};
  const request=(method:string,path:string,body:unknown)=>authenticatedFetch(base+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const created=await request('POST','',original);assert.equal(created.status,201);
  const {id}=await created.json();
  const updated={...original,name:'Bearbeiteter Vertrag',provider:'Neuer Anbieter',price_cents:1299,billing_interval:'quarterly',category:'Sonstiges',start_date:'2024-02-29',end_date:'2028-02-29',notice_period:2,notice_unit:'weeks',renewal_rule:'monthly'};
  assert.equal((await request('PUT','/'+id,updated)).status,200);
  async function read(){const response=await authenticatedFetch(base);assert.equal(response.status,200);return (await response.json()).contracts;}
  let rows=await read();assert.equal(rows.length,1);assert.equal(rows[0].id,id);
  for(const [key,value] of Object.entries(updated))assert.equal(rows[0][key],value,key);
  const umlauts={...updated,name:'Ärztliche Übungen – größter Überblick',provider:'Müller & Söhne',category:'Büro & Zubehör'};
  assert.equal((await request('PUT','/'+id,umlauts)).status,200);
  const unicodeDetail=await (await authenticatedFetch(base+'/'+id)).json();
  for(const field of ['name','provider','category'] as const)assert.equal(unicodeDetail.contract[field],umlauts[field]);
  const unicodeList=await read();
  for(const field of ['name','provider','category'] as const)assert.equal(unicodeList.find((c:any)=>c.id===id)[field],umlauts[field]);
  assert.equal((await request('PUT','/'+id,updated)).status,200);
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
  const dashboard=await authenticatedFetch(`http://127.0.0.1:${port}/api/dashboard`);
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
  const nextForecast=(await (await authenticatedFetch(`http://127.0.0.1:${port}/api/dashboard`)).json()).forecast;
  assert.equal(nextForecast.reduce((sum:number,point:{amount_cents:number},index:number)=>sum+point.amount_cents-forecast[index].amount_cents,0),1000000);
  assert.equal((await request('PUT','/'+id,{...updated,reminder_days:[0]})).status,400);
  assert.equal((await request('POST','',{...updated,reminder_days:[366]})).status,400);
  assert.equal((await request('PUT','/'+id,{...updated,reminder_days:[21,5,21]})).status,200);
  await read();rows=await read();
  const reminderContract=rows.find((row:{id:string})=>row.id===id);
  assert.deepEqual(reminderContract.reminder_days,[21,5]);
  const inspection=new pg.Client({connectionString:url.toString()});await inspection.connect();
  try{
   // Catch up only affected contracts; archived/future/already processed rows stay untouched.
   await inspection.query('BEGIN');
   try{
    const ids:string[]=[];
    for(const [interval,startDate] of [['monthly','2024-01-31'],['quarterly','2024-01-15'],['yearly','2024-02-29']]){
     const cid=(await inspection.query("INSERT INTO contracts(name,provider,price_cents,billing_interval) VALUES('Backlog','Test',1000,$1) RETURNING id",[interval])).rows[0].id;ids.push(cid);
     await inspection.query("INSERT INTO contract_terms(contract_id,start_date,end_date,notice_period,notice_unit,renewal_rule) VALUES($1,$2,'2025-01-31',14,'days','monthly')",[cid,startDate]);
    }
    assert.deepEqual(await syncDuePayments(inspection as unknown as PoolClient,'2024-03-31'),{contracts:3,payments:5});
    const caughtUp=(await inspection.query('SELECT * FROM payments WHERE contract_id=ANY($1::uuid[]) ORDER BY id',[ids])).rows;
    assert.equal(caughtUp.length,5);
    const queries:string[]=[];
    const tracked={query:(sql:string,args:unknown[])=>{queries.push(sql);return inspection.query(sql,args);}} as unknown as PoolClient;
    assert.deepEqual(await syncDuePayments(tracked,'2024-03-31'),{contracts:0,payments:0});
    assert.equal(queries.length,1);assert.match(queries[0],/SELECT EXISTS/);assert.ok(!queries[0].includes('FOR UPDATE'));
    assert.deepEqual((await inspection.query('SELECT * FROM payments WHERE contract_id=ANY($1::uuid[]) ORDER BY id',[ids])).rows,caughtUp);
   }finally{await inspection.query('ROLLBACK');}
   let records=await inspection.query("SELECT offset_days,deadline_date::text AS cutoff,(remind_at AT TIME ZONE 'Europe/Berlin')::date::text AS remind_on FROM reminders WHERE contract_id=$1 ORDER BY offset_days DESC",[id]);
   assert.equal(records.rowCount,2,'Wiederholte Abrufe dürfen keine doppelten Erinnerungen anlegen');
   for(const record of records.rows){assert.equal(record.cutoff,reminderContract.cancellation_deadline);assert.equal(record.remind_on,addDays(record.cutoff,-record.offset_days));}
   const changed={...updated,end_date:'2028-03-29',notice_period:3,reminder_days:[10]};
   assert.equal((await request('PUT','/'+id,changed)).status,200);
   records=await inspection.query('SELECT offset_days,deadline_date::text AS cutoff FROM reminders WHERE contract_id=$1',[id]);
   assert.equal(records.rowCount,1);assert.equal(records.rows[0].offset_days,10);assert.equal(records.rows[0].cutoff,'2028-03-08');
   assert.equal((await request('PUT','/'+id,{...changed,reminder_days:[]})).status,200);
   assert.equal((await inspection.query('SELECT 1 FROM reminders WHERE contract_id=$1',[id])).rowCount,0);
   const beforeConcurrent=(await inspection.query('SELECT count(*)::int AS count FROM payments')).rows[0].count;
   await Promise.all(Array.from({length:5},()=>authenticatedFetch(`http://127.0.0.1:${port}/api/dashboard`)));
   assert.equal((await inspection.query('SELECT count(*)::int AS count FROM payments')).rows[0].count,beforeConcurrent,'Parallel requests must not duplicate payments');
   const emptyDetails=await authenticatedFetch(base+'/'+scheduledId);
   assert.equal(emptyDetails.status,200);
   const empty=await emptyDetails.json();assert.equal(empty.statistics.paid_total_cents,0);assert.equal(empty.payments.length,0);assert.equal(empty.statistics.annual_share_percent,null);
   assert.equal((await authenticatedFetch(base+'/invalid')).status,400);
   assert.equal((await authenticatedFetch(base+'/00000000-0000-4000-8000-000000000000')).status,404);
   const baseline=await (await authenticatedFetch(base+'/'+id)).json();
   await inspection.query("INSERT INTO payments(contract_id,amount_cents,paid_at,period_start_date) VALUES($1,1000,now()-interval '1 day',$3),($1,2000,now()-interval '35 days',$3),($1,500,now(),$3),($1,9000,now()+interval '1 month',$3),($2,4000,now()-interval '1 day',$4)",[id,scheduledId,todayBerlin(),start]);
   const detailResponse=await authenticatedFetch(base+'/'+id);assert.equal(detailResponse.status,200);
   const detail=await detailResponse.json();
   assert.equal(detail.contract.id,id);assert.equal(detail.contract.name,updated.name);
   assert.equal(detail.statistics.paid_total_cents,baseline.statistics.paid_total_cents+3500);assert.equal(detail.statistics.paid_count,baseline.statistics.paid_count+3);assert.equal(detail.statistics.average_payment_cents,Math.round((baseline.statistics.paid_total_cents+3500)/(baseline.statistics.paid_count+3)));
   assert.equal(detail.statistics.open_due_cents,0);assert.equal(detail.statistics.open_due_count,0);
   assert.equal(detail.statistics.annual_cost_cents,5196);assert.equal(detail.statistics.annual_share_percent,100);assert.equal(detail.statistics.annual_rank,1);
   assert.equal(detail.history.length,12);assert.equal(detail.history.reduce((sum:number,point:{amount_cents:number})=>sum+point.amount_cents,0),baseline.history.reduce((sum:number,point:{amount_cents:number})=>sum+point.amount_cents,0)+3500);
   assert.equal(detail.payments.length,baseline.payments.length+3);
   const overviewResponse=await authenticatedFetch(`http://127.0.0.1:${port}/api/payments/overview`);
   assert.equal(overviewResponse.status,200);
   const overview=await overviewResponse.json();
   assert.equal(overview.months.length,12);
   assert.ok(!overview.events.some((event:{contract_id:string;kind:string})=>event.contract_id===scheduledId&&event.kind==='forecast'),'Early payment settles the initial period');
   assert.equal(overview.events.filter((event:{kind:string})=>event.kind==='paid').length,1);
   assert.ok(overview.events.every((event:{day:string})=>event.day>=todayBerlin()));
   const dashboardAfter=await (await authenticatedFetch(`http://127.0.0.1:${port}/api/dashboard`)).json();
   assert.deepEqual(dashboardAfter.forecast,overview.months);
   assert.deepEqual(dashboardAfter.upcoming,overview.upcoming);
   assert.equal((await request('PUT','/'+id,{...changed,billing_day:0})).status,400);
   assert.equal((await request('POST','',{...original,notice_rule:'month_day',notice_day:null})).status,400);
   assert.equal((await request('PUT','/'+id,{...changed,billing_day:1,notice_rule:'month_day',notice_day:10})).status,200);
   const rules=(await (await authenticatedFetch(base+'/'+id)).json()).contract;
   assert.equal(rules.billing_day,1);assert.equal(rules.notice_rule,'month_day');assert.equal(rules.notice_day,10);
   assert.equal((await request('PUT','/'+id,{...changed,billing_day:null,notice_rule:'relative',notice_day:null})).status,200);
   const reset=(await (await authenticatedFetch(base+'/'+id)).json()).contract;assert.equal(reset.billing_day,null);assert.equal(reset.notice_rule,'relative');
   assert.equal((await request('POST','',{...original,end_date:original.start_date})).status,400);
   await inspection.query("INSERT INTO payments(contract_id,amount_cents,paid_at,period_start_date) VALUES($1,100,$2::date::timestamp AT TIME ZONE 'Europe/Berlin',$3)",[scheduledId,addDays(start,1),addMonths(start,12)]);
   await inspection.query("UPDATE contracts SET status='cancelled' WHERE id=$1",[scheduledId]);
   await inspection.query("INSERT INTO payments(contract_id,amount_cents,paid_at,period_start_date) VALUES($1,777,$2::date::timestamp AT TIME ZONE 'Europe/Berlin',$2)",[scheduledId,addDays(todayBerlin(),-2)]);
   const cancelledOverview=await (await authenticatedFetch(`http://127.0.0.1:${port}/api/payments/overview`)).json();
   assert.ok(!cancelledOverview.overdue.some((e:{contract_id:string;amount_cents:number})=>e.contract_id===scheduledId&&e.amount_cents===777));
   assert.ok((await inspection.query('SELECT paid_at FROM payments WHERE contract_id=$1 AND amount_cents=777',[scheduledId])).rows[0].paid_at);
   assert.ok(cancelledOverview.events.some((e:{contract_id:string;kind:string})=>e.contract_id===scheduledId&&e.kind==='forecast'));
   await assert.rejects(inspection.query("INSERT INTO payments(contract_id,amount_cents,paid_at) VALUES($1,100,$2::date::timestamp AT TIME ZONE 'Europe/Berlin')",[id,start]),(error:any)=>error.code==='23502');
   // Cancelling a renewed contract must freeze its reachable end, not its first end.
   const beforeCancel=(await (await authenticatedFetch(base+'/'+id)).json());
   const expectedEnd=cancellationInfo(beforeCancel.contract,todayBerlin()).cancellation_end_date;
   const cancelResponse=await request('POST','/'+id+'/cancel',{});
   assert.equal(cancelResponse.status,200);
   assert.equal((await cancelResponse.json()).cancellation_effective_date,expectedEnd);
   const afterCancel=await (await authenticatedFetch(base+'/'+id)).json();
   assert.equal(afterCancel.contract.status,'cancelled');
   assert.equal(afterCancel.contract.end_date,expectedEnd);
   assert.equal(afterCancel.contract.initial_end_date,beforeCancel.contract.initial_end_date);
   assert.equal(afterCancel.contract.current_end_date,expectedEnd);
   assert.equal(afterCancel.contract.cancellation_end_date,expectedEnd);
   assert.equal(afterCancel.statistics.paid_count,beforeCancel.statistics.paid_count);
   assert.equal(afterCancel.statistics.annual_share_percent,100);
   assert.equal((await request('POST','/'+id+'/cancel',{})).status,409);
   assert.equal((await request('POST','/invalid/cancel',{})).status,400);
   const cancelledForecast=await (await authenticatedFetch(`http://127.0.0.1:${port}/api/payments/overview`)).json();
   assert.ok(cancelledForecast.next_payments.filter((e:any)=>e.contract_id===id).every((e:any)=>e.day<expectedEnd));
   assert.equal((await inspection.query('SELECT count(*)::int AS n FROM reminders WHERE contract_id=$1 AND sent_at IS NULL',[id])).rows[0].n,0);
   // Simulate reaching the recorded end: reads must archive, exclude statistics,
   // retain every existing payment and never book a new period at the end.
   await inspection.query('UPDATE contracts SET cancellation_effective_date=$2 WHERE id=$1',[id,todayBerlin()]);
   const endedList=await (await authenticatedFetch(base)).json();
   assert.ok(!endedList.contracts.some((c:any)=>c.id===id));
   const endedDetail=await (await authenticatedFetch(base+'/'+id)).json();
   assert.equal(endedDetail.contract.status,'archived');
   assert.equal(endedDetail.contract.next_payment,null);
   assert.equal(endedDetail.statistics.annual_share_percent,null);
   assert.equal(endedDetail.statistics.paid_count,beforeCancel.statistics.paid_count);
   assert.equal(endedDetail.statistics.paid_total_cents,beforeCancel.statistics.paid_total_cents);
   const endedForecast=await (await authenticatedFetch(`http://127.0.0.1:${port}/api/payments/overview`)).json();
   assert.ok(!endedForecast.next_payments.some((e:any)=>e.contract_id===id));
   // Persisted renewals retain anchors across separate reconciliations.
   await inspection.query('BEGIN');
   try{
    const monthlyId=(await inspection.query("INSERT INTO contracts(name,provider,price_cents,billing_interval) VALUES('Anchor month','Test',100,'monthly') RETURNING id")).rows[0].id;
    const yearlyId=(await inspection.query("INSERT INTO contracts(name,provider,price_cents,billing_interval) VALUES('Anchor year','Test',100,'yearly') RETURNING id")).rows[0].id;
    await inspection.query("INSERT INTO contract_terms(contract_id,start_date,end_date,initial_end_date,notice_period,notice_unit,renewal_rule) VALUES($1,'2020-01-01','2024-01-31','2024-01-31',7,'days','monthly'),($2,'2020-01-01','2024-02-29','2024-02-29',7,'days','yearly')",[monthlyId,yearlyId]);
    const readEnd=async(cid:string)=>(await inspection.query('SELECT end_date,initial_end_date FROM contract_terms WHERE contract_id=$1',[cid])).rows[0];
    await syncContractEnds(inspection,'2024-01-31');
    assert.deepEqual(await readEnd(monthlyId),{end_date:'2024-02-29',initial_end_date:'2024-01-31'});
    await syncContractEnds(inspection,'2024-02-29');
    assert.equal((await readEnd(monthlyId)).end_date,'2024-03-31');
    assert.equal((await readEnd(yearlyId)).end_date,'2025-02-28');
    await syncContractEnds(inspection,'2028-02-28');
    assert.equal((await readEnd(yearlyId)).end_date,'2028-02-29');
    await inspection.query("UPDATE contracts SET status='cancelled',cancellation_effective_date='2028-03-31' WHERE id=$1",[monthlyId]);
    await inspection.query("UPDATE contract_terms SET end_date='2028-03-31' WHERE contract_id=$1",[monthlyId]);
    await syncContractEnds(inspection,'2030-01-01');
    assert.equal((await readEnd(monthlyId)).end_date,'2028-03-31');
   }finally{await inspection.query('ROLLBACK');}
   const expired={...original,name:'Ended',billing_interval:'monthly',renewal_rule:'none',start_date:'2020-01-01',end_date:'2020-02-01'};
   const expiredResponse=await request('POST','',expired);assert.equal(expiredResponse.status,201);
   const expiredId=(await expiredResponse.json()).id;
   const expiredDetails=await (await authenticatedFetch(base+'/'+expiredId)).json();assert.equal(expiredDetails.statistics.active_days,31);
   assert.equal(expiredDetails.contract.next_payment,null);
   // Archive includes cancellations that have ended and expired fixed terms,
   // while keeping pending cancellations and active contracts outside it.
   await inspection.query("INSERT INTO payments(contract_id,amount_cents,paid_at,period_start_date) VALUES($1,999,$2::date::timestamp AT TIME ZONE 'Europe/Berlin',$2)",[expiredId,addDays(todayBerlin(),10)]);
   const archiveResponse=await authenticatedFetch(`http://127.0.0.1:${port}/api/archive`);
   assert.equal(archiveResponse.status,200);
   const archive=await archiveResponse.json();
   const archivedCancellation=archive.contracts.find((c:any)=>c.id===id);
   const archivedFixed=archive.contracts.find((c:any)=>c.id===expiredId);
   assert.ok(archivedCancellation);assert.ok(archivedFixed);
   assert.ok(!archive.contracts.some((c:any)=>c.id===scheduledId));
   assert.equal(archivedCancellation.paid_total_cents,beforeCancel.statistics.paid_total_cents);
   assert.equal(archivedCancellation.paid_count,beforeCancel.statistics.paid_count);
   assert.equal(archivedCancellation.end_date,todayBerlin());
   assert.equal(archivedFixed.active_days,31);
   assert.equal(archivedFixed.start_date,'2020-01-01');assert.equal(archivedFixed.end_date,'2020-02-01');
   assert.equal(archivedFixed.paid_total_cents,expiredDetails.statistics.paid_total_cents);
   assert.equal(archivedFixed.paid_count,expiredDetails.statistics.paid_count);
   assert.equal(archivedFixed.average_payment_cents,expiredDetails.statistics.average_payment_cents);
   assert.equal(archivedFixed.first_payment_date,'2020-01-01');assert.equal(archivedFixed.last_payment_date,'2020-01-01');


   // A second account must never read or mutate the first account's data.
   await inspection.query('INSERT INTO users(username,password_hash) VALUES($1,$2)',['second',await hashPassword('second-password-123')]);
   const otherLogin=await fetch(`http://127.0.0.1:${port}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'second',password:'second-password-123'})});
   assert.equal(otherLogin.status,200);
   const otherCookie=otherLogin.headers.get('set-cookie')!.split(';')[0];
   const other=(path:string,options:RequestInit={})=>fetch(`http://127.0.0.1:${port}/api`+path,{...options,headers:{'Content-Type':'application/json',Cookie:otherCookie}});
   assert.deepEqual((await (await other('/contracts')).json()).contracts,[]);
   assert.deepEqual((await (await other('/archive')).json()).contracts,[]);
   assert.equal((await other('/contracts/'+id)).status,404);
   assert.equal((await other('/contracts/'+id,{method:'PUT',body:JSON.stringify(updated)})).status,404);
   assert.equal((await other('/contracts/'+id+'/cancel',{method:'POST'})).status,404);
   const otherOverview=await (await other('/payments/overview')).json();
   assert.deepEqual(otherOverview.upcoming,[]);
   assert.ok(otherOverview.months.every((m:any)=>m.amount_cents===0));
   const newOther=await other('/contracts',{method:'POST',body:JSON.stringify({...original,name:'Only second'})});
   assert.equal(newOther.status,201);const otherId=(await newOther.json()).id;
   assert.equal((await authenticatedFetch(base+'/'+otherId)).status,404);
   assert.equal((await other('/contracts/'+otherId)).status,200);
   // Authorization is enforced by the API, independently of any UI or supplied owner ID.
   const owner=(await inspection.query('SELECT user_id FROM contracts WHERE id=$1',[otherId])).rows[0].user_id;
   const firstOwner=(await inspection.query('SELECT user_id FROM contracts WHERE id=$1',[id])).rows[0].user_id;
   const snapshot=async()=>({
    contract:(await inspection.query('SELECT * FROM contracts WHERE id=$1',[otherId])).rows,
    terms:(await inspection.query('SELECT * FROM contract_terms WHERE contract_id=$1',[otherId])).rows,
    payments:(await inspection.query('SELECT * FROM payments WHERE contract_id=$1 ORDER BY id',[otherId])).rows,
    reminders:(await inspection.query('SELECT * FROM reminders WHERE contract_id=$1 ORDER BY id',[otherId])).rows,
   });
   const protectedBefore=await snapshot();
   for(const target of [otherId,expiredId,scheduledId]){
    const attack=target===otherId?authenticatedFetch:(url:string,options:RequestInit={})=>fetch(url,{...options,headers:{...options.headers,Cookie:otherCookie}});
    for(const method of ['GET','PUT','POST']){
     const path=base+'/'+target+(method==='POST'?'/cancel':'')+'?user_id='+owner;
     const response=await attack(path,{method,headers:{'Content-Type':'application/json','X-User-Id':owner},...(method==='PUT'?{body:JSON.stringify({...original,user_id:owner})}:{})});
     assert.equal(response.status,404,`${method} must reject a foreign contract ${target}`);
    }
   }
   assert.deepEqual(await snapshot(),protectedBefore,'Denied requests must not change contracts, terms, payments or reminders');
   // Own updates remain possible, but cannot transfer ownership through mass assignment.
   assert.equal((await other('/contracts/'+otherId,{method:'PUT',body:JSON.stringify({...original,user_id:firstOwner,name:'Still second'})})).status,200);
   assert.equal((await inspection.query('SELECT user_id FROM contracts WHERE id=$1',[otherId])).rows[0].user_id,owner);
   const forgedCreate=await other('/contracts',{method:'POST',body:JSON.stringify({...original,user_id:firstOwner,name:'Owned by session'})});
   assert.equal(forgedCreate.status,201);const forgedId=(await forgedCreate.json()).id;
   assert.equal((await inspection.query('SELECT user_id FROM contracts WHERE id=$1',[forgedId])).rows[0].user_id,owner);
   assert.equal((await authenticatedFetch(base+'/'+forgedId)).status,404);
   for(const endpoint of ['/contracts?user_id='+firstOwner,'/archive','/dashboard','/payments/overview']){
    const response=await other(endpoint);assert.equal(response.status,200);
    const body=await response.json();
    const encoded=JSON.stringify(body);
    for(const foreignId of [id,expiredId,scheduledId])assert.ok(!encoded.includes(foreignId),`${endpoint} must not expose foreign data`);
    if(endpoint.startsWith('/contracts'))assert.ok(body.contracts.every((c:any)=>c.user_id===owner));
    if(endpoint==='/payments/overview'){
     for(const key of ['events','upcoming','next_payments','overdue'])assert.ok(body[key].every((e:any)=>[otherId,forgedId].includes(e.contract_id)));
     assert.ok(body.months.every((m:any)=>m.monthly_cents===original.price_cents*2/12));
    }
   }
   const ownDetail=await (await other('/contracts/'+otherId)).json();
   assert.equal(ownDetail.statistics.annual_share_percent,50);
   const stolen=(await other('/contracts/'+id)).status;assert.equal(stolen,404);
   const unicodeCreated=await other('/contracts',{method:'POST',body:JSON.stringify({...original,name:'Öko – grüner Alltag',provider:'Müller & Söhne',category:'Büro & Zubehör'})});
   assert.equal(unicodeCreated.status,201);
   const unicodeId=(await unicodeCreated.json()).id;
   const unicodeStored=(await (await other('/contracts/'+unicodeId)).json()).contract;
   assert.equal(unicodeStored.name,'Öko – grüner Alltag');
   assert.equal(unicodeStored.provider,'Müller & Söhne');assert.equal(unicodeStored.category,'Büro & Zubehör');
   for(const Cookie of ['', 'abomanager_session='+ 'f'.repeat(64)]){
    for(const [method,path] of [['GET',''],['GET','/'+otherId],['POST',''],['PUT','/'+otherId],['POST','/'+otherId+'/cancel']]){
     const denied=await fetch(base+path,{method,headers:{Cookie,'Content-Type':'application/json','X-User-Id':owner},...(method==='POST'||method==='PUT'?{body:JSON.stringify(original)}:{})});
     assert.equal(denied.status,401);
    }
   }
   const crossSite=await other('/auth/logout',{method:'POST',headers:{}});
   assert.equal(crossSite.status,200);
   assert.equal((await other('/contracts')).status,401);
   const expiredLogin=await authenticatedFetch(`http://127.0.0.1:${port}/api/auth/session`);assert.equal((await expiredLogin.json()).user.username,'bestand');
   const register=(body:unknown)=>fetch(`http://127.0.0.1:${port}/api/auth/register`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   for(const body of [{username:'  ',password:'12345678'},{username:'new',password:'short'},{username:'new',password:'        '}])assert.equal((await register(body)).status,400);
   const registrations=await Promise.all([register({username:' Registered ',password:'new-password-123'}),register({username:'Registered',password:'new-password-123'})]);
   assert.deepEqual(registrations.map(r=>r.status).sort(),[201,409]);
   const registered=registrations.find(r=>r.status===201)!;
   const account=await registered.json();assert.equal(account.user.username,'Registered');assert.equal(account.user.password_hash,undefined);
   const stored=(await inspection.query('SELECT password_hash FROM users WHERE id=$1',[account.user.id])).rows[0];
   assert.notEqual(stored.password_hash,'new-password-123');assert.ok(await verifyPassword('new-password-123',stored.password_hash));
   const registeredCookie=registered.headers.get('set-cookie')!.split(';')[0];
   const registeredFetch=(path:string,options:RequestInit={})=>fetch(`http://127.0.0.1:${port}/api`+path,{...options,headers:{Cookie:registeredCookie}});
   assert.equal((await (await registeredFetch('/auth/session')).json()).user.id,account.user.id);
   assert.deepEqual((await (await registeredFetch('/contracts')).json()).contracts,[]);
   assert.equal((await registeredFetch('/contracts/'+id)).status,404);
   assert.deepEqual((await (await registeredFetch('/archive')).json()).contracts,[]);
   assert.equal((await registeredFetch('/auth/logout',{method:'POST'})).status,200);
   assert.equal((await registeredFetch('/contracts')).status,401);
   const registeredLogin=await fetch(`http://127.0.0.1:${port}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'Registered',password:'new-password-123'})});
   assert.equal(registeredLogin.status,200);
   await inspection.query("UPDATE sessions SET expires_at=now()-interval '1 second'");
   assert.equal((await authenticatedFetch(base)).status,401);
  }finally{await inspection.end();}
 }finally{
  if(api&&api.exitCode===null){const ended=once(api,'exit');api.kill();await ended;}
  await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
  await admin.end();
 }
});

import express from 'express';
import {z} from 'zod';
import {pool} from './db.ts';
import {cancellationInfo,syncReminders} from './reminders.ts';
import {addDays,nextPayment,todayBerlin} from './dates.ts';
import {paymentForecast,dailyPaymentForecast} from './forecast.ts';
const app=express(); app.use(express.json({limit:'32kb'}));
const input=z.object({name:z.string().trim().min(1).max(100),provider:z.string().trim().min(1).max(100),price_cents:z.number().int().min(1,{message:'Der Preis muss mindestens 0,01 Euro betragen.'}).max(100000000),billing_interval:z.enum(['monthly','quarterly','yearly']),category:z.string().trim().min(1).max(80),reminder_days:z.array(z.number().int().min(1).max(365)).max(10).transform(values=>[...new Set(values)].sort((a,b)=>b-a)).optional(),start_date:z.iso.date().refine(v=>v>='1900-01-01'&&v<='2200-12-31'),end_date:z.iso.date().refine(v=>v>='1900-01-01'&&v<='2200-12-31'),notice_period:z.number().int().min(1,{message:'Die Kündigungsfrist muss mindestens 1 Tag, 1 Woche oder 1 Monat betragen.'}).max(365),notice_unit:z.enum(['days','weeks','months']),renewal_rule:z.enum(['none','monthly','yearly'])}).refine(v=>v.end_date>=v.start_date,{message:'Das Vertragsende muss nach dem Beginn liegen.'});
app.get('/api/contracts',async(_req,res)=>{
 const syncClient=await pool.connect();
 try{await syncClient.query('BEGIN');await syncReminders(syncClient,todayBerlin());await syncClient.query('COMMIT');}catch(error){await syncClient.query('ROLLBACK');throw error;}finally{syncClient.release();}
 const {rows}=await pool.query("SELECT c.*,t.start_date,t.end_date,t.notice_period,t.notice_unit,t.renewal_rule FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.status='active' ORDER BY c.name");
 const today=todayBerlin();
 res.json({today,contracts:rows.filter(r=>r.renewal_rule!=='none'||r.end_date>=today).map(r=>{const info=cancellationInfo(r,today);const end=info.current_end_date;return {...r,...info,reminders:r.reminder_days.map((offset:number)=>({offset_days:offset,remind_on:addDays(info.cancellation_deadline,-offset)})),next_payment:nextPayment(r.start_date,r.billing_interval,today)>end?null:nextPayment(r.start_date,r.billing_interval,today)};})});
});
app.get('/api/dashboard',async(_req,res)=>{
 const {rows}=await pool.query("SELECT c.price_cents,c.billing_interval,t.* FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.status='active'");
 const today=todayBerlin();
 res.json({forecast:paymentForecast(rows,today),daily_forecast:dailyPaymentForecast(rows,today)});
});
app.post('/api/contracts',async(req,res)=>{
 const parsed=input.safeParse(req.body); if(!parsed.success){res.status(400).json({error:'Bitte prüfe die Vertragsdaten.',details:parsed.error.issues.map(i=>i.message)});return;}
 const v=parsed.data; const client=await pool.connect();
 try{await client.query('BEGIN');const {rows}=await client.query('INSERT INTO contracts(name,provider,price_cents,billing_interval,category,reminder_days) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[v.name,v.provider,v.price_cents,v.billing_interval,v.category,v.reminder_days??[30,14,7]]);await client.query('INSERT INTO contract_terms(contract_id,start_date,end_date,notice_period,notice_unit,renewal_rule) VALUES($1,$2,$3,$4,$5,$6)',[rows[0].id,v.start_date,v.end_date,v.notice_period,v.notice_unit,v.renewal_rule]);await syncReminders(client,todayBerlin());await client.query('COMMIT');res.status(201).json(rows[0]);}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
});
app.put('/api/contracts/:id',async(req,res)=>{
 if(!z.uuid().safeParse(req.params.id).success){res.status(400).json({error:'Die Vertrags-ID ist ungültig.'});return;}
 const parsed=input.safeParse(req.body);
 if(!parsed.success){res.status(400).json({error:'Bitte prüfe die Vertragsdaten.',details:parsed.error.issues.map(i=>i.message)});return;}
 const v=parsed.data;
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const updated=await client.query('UPDATE contracts SET name=$1,provider=$2,price_cents=$3,billing_interval=$4,category=$5,reminder_days=COALESCE($7::int[],reminder_days) WHERE id=$6 RETURNING id',[v.name,v.provider,v.price_cents,v.billing_interval,v.category,req.params.id,v.reminder_days??null]);
  if(!updated.rowCount){await client.query('ROLLBACK');res.status(404).json({error:'Der Vertrag wurde nicht gefunden. Bitte lade die Übersicht neu.'});return;}
  const terms=await client.query('UPDATE contract_terms SET start_date=$1,end_date=$2,notice_period=$3,notice_unit=$4,renewal_rule=$5 WHERE contract_id=$6',[v.start_date,v.end_date,v.notice_period,v.notice_unit,v.renewal_rule,req.params.id]);
  if(terms.rowCount!==1)throw new Error('Die Vertragsbedingungen fehlen.');
  await syncReminders(client,todayBerlin());
  await client.query('COMMIT');
  res.json(updated.rows[0]);
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.use((error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{console.error(error);res.status(error instanceof SyntaxError?400:503).json({error:error instanceof SyntaxError?'Die Anfrage enthält ungültiges JSON.':'Daten konnten nicht geladen oder gespeichert werden. Bitte prüfe die PostgreSQL-Verbindung und die Datenbank-Einrichtung.'});});
app.listen(Number(process.env.PORT)||3001,'127.0.0.1',()=>console.log('API: http://127.0.0.1:3001'));


import express from 'express';
import {installAuth} from './auth.ts';
import {z} from 'zod';
import {pool} from './db.ts';
import {cancellationInfo,syncReminders} from './reminders.ts';
import {addMonths,todayBerlin,elapsedDays} from './dates.ts';
import {loadPaymentOverview} from './payment-data.ts';
import {contractInputSchema} from '../shared/contract-input.ts';
import {syncDuePayments,synchronizePayments} from './payment-sync.ts';
import {syncContractEnds} from './contract-lifecycle.ts';
import {contractView} from './contract-view.ts';

const app=express(); app.use(express.json({limit:'32kb'}));
installAuth(app);
const input=contractInputSchema;
app.use('/api',async(_req,_res,next)=>{try{await synchronizePayments();next();}catch(error){next(error);}});
const paymentTimer=setInterval(()=>{void synchronizePayments().catch(error=>console.error('Automatische Zahlungsbuchung fehlgeschlagen:',error.message));},60000);
paymentTimer.unref();
void synchronizePayments().catch(error=>console.error('Automatische Zahlungsbuchung beim Start fehlgeschlagen:',error.message));
app.get('/api/contracts',async(_req,res)=>{
 const syncClient=await pool.connect();
 try{await syncClient.query('BEGIN');await syncReminders(syncClient,todayBerlin());await syncClient.query('COMMIT');}catch(error){await syncClient.query('ROLLBACK');throw error;}finally{syncClient.release();}
 const {rows}=await pool.query("SELECT c.*,t.start_date,t.end_date,t.initial_end_date,t.notice_period,t.notice_unit,t.renewal_rule,t.notice_rule,t.notice_day FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.user_id=$1 AND c.status IN ('active','cancelled') ORDER BY c.name",[res.locals.user.id]);
 const today=todayBerlin();
 const overview=await loadPaymentOverview(today,undefined,res.locals.user.id);
 res.json({today,contracts:rows.filter(r=>r.status==='cancelled'?(r.cancellation_effective_date??r.end_date)>today:r.renewal_rule!=='none'||r.end_date>today).map(r=>contractView(r,today,overview.next_payments))});
});
app.get('/api/dashboard',async(_req,res)=>{
 const overview=await loadPaymentOverview(todayBerlin(),undefined,res.locals.user.id);
 res.json({forecast:overview.months,daily_forecast:overview.daily_forecast,upcoming:overview.upcoming,overdue:overview.overdue,overdue_cents:overview.overdue_cents,warnings:overview.warnings});
});
app.get('/api/payments/overview',async(_req,res)=>{res.json(await loadPaymentOverview(todayBerlin(),undefined,res.locals.user.id));});
app.get('/api/archive',async(_req,res)=>{
 const today=todayBerlin();
 const {rows}=await pool.query(`SELECT c.id,c.name,c.provider,c.category,c.price_cents,c.billing_interval,
  c.status,c.cancellation_effective_date,t.start_date,COALESCE(c.cancellation_effective_date,t.end_date) AS end_date,
  p.paid_total_cents,p.paid_count,p.first_payment_date,p.last_payment_date
  FROM contracts c JOIN contract_terms t ON t.contract_id=c.id
  LEFT JOIN LATERAL (
   SELECT COALESCE(SUM(amount_cents),0) AS paid_total_cents,COUNT(*)::int AS paid_count,
    (MIN(paid_at) AT TIME ZONE 'Europe/Berlin')::date AS first_payment_date,
    (MAX(paid_at) AT TIME ZONE 'Europe/Berlin')::date AS last_payment_date
   FROM payments WHERE contract_id=c.id AND paid_at<=now()
  ) p ON true
  WHERE c.user_id=$2 AND (c.status='archived' OR ((c.status='cancelled' OR t.renewal_rule='none') AND COALESCE(c.cancellation_effective_date,t.end_date)<=$1))
  ORDER BY end_date DESC,c.name,c.id`,[today,res.locals.user.id]);
 res.json({today,contracts:rows.map(row=>{
  const total=Number(row.paid_total_cents);
  return {...row,paid_total_cents:total,active_days:elapsedDays({...row,renewal_rule:'none'},today),average_payment_cents:row.paid_count?Math.round(total/row.paid_count):null};
 })});
});
app.get('/api/contracts/:id',async(req,res)=>{
 if(!z.uuid().safeParse(req.params.id).success){res.status(400).json({error:'Die Vertrags-ID ist ungültig.'});return;}
 const client=await pool.connect();
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const {rows}=await client.query('SELECT c.*,t.start_date,t.end_date,t.initial_end_date,t.notice_period,t.notice_unit,t.renewal_rule,t.notice_rule,t.notice_day FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.id=$1 AND c.user_id=$2',[req.params.id,res.locals.user.id]);
  if(!rows.length){await client.query('ROLLBACK');res.status(404).json({error:'Dieser Vertrag wurde nicht gefunden.'});return;}
  const today=todayBerlin(),row=rows[0];
  const portfolio=await client.query("SELECT c.id,c.price_cents,c.billing_interval FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.user_id=$2 AND c.status IN ('active','cancelled') AND t.start_date<=$1 AND ((c.status='active' AND t.renewal_rule<>'none') OR COALESCE(c.cancellation_effective_date,t.end_date)>$1)",[today,res.locals.user.id]);
  const payments=await client.query("SELECT id,amount_cents,paid_at,(paid_at AT TIME ZONE 'Europe/Berlin')::date::text AS paid_date FROM payments WHERE contract_id=$1 AND paid_at<=now() ORDER BY paid_at DESC,id",[row.id]);
  const annual=(c:typeof row)=>c.price_cents*(c.billing_interval==='yearly'?1:c.billing_interval==='quarterly'?4:12);
  const annualTotal=portfolio.rows.reduce((sum,c)=>sum+annual(c),0);
  const included=portfolio.rows.some(c=>c.id===row.id);
  const paidTotal=payments.rows.reduce((sum,p)=>sum+p.amount_cents,0);
  const overview=await loadPaymentOverview(today,client,res.locals.user.id);
  const contract=contractView(row,today,overview.next_payments);
  const startMonth=today.slice(0,7)+'-01';
  const history=Array.from({length:12},(_,index)=>{const month=addMonths(startMonth,index-11);return {month,amount_cents:payments.rows.filter(p=>p.paid_date.slice(0,7)===month.slice(0,7)).reduce((sum,p)=>sum+p.amount_cents,0)};});
  await client.query('COMMIT');
  res.json({today,contract,payments:payments.rows,history,statistics:{paid_total_cents:paidTotal,paid_count:payments.rows.length,average_payment_cents:payments.rows.length?Math.round(paidTotal/payments.rows.length):null,annual_cost_cents:annual(row),monthly_cost_cents:annual(row)/12,annual_share_percent:included&&annualTotal?annual(row)/annualTotal*100:null,annual_rank:included?1+portfolio.rows.filter(c=>annual(c)>annual(row)).length:null,active_days:elapsedDays(row.status==='active'?row:{...row,end_date:row.cancellation_effective_date??row.end_date,renewal_rule:'none'},today),open_due_cents:0,open_due_count:0}});
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.post('/api/contracts',async(req,res)=>{
 const parsed=input.safeParse(req.body); if(!parsed.success){res.status(400).json({error:'Bitte prüfe die Vertragsdaten.',details:parsed.error.issues.map(i=>i.message)});return;}
 const v=parsed.data; const client=await pool.connect();
 try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(907532)');const {rows}=await client.query('INSERT INTO contracts(name,provider,price_cents,billing_interval,category,reminder_days,billing_day,user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[v.name,v.provider,v.price_cents,v.billing_interval,v.category,v.reminder_days??[30,14,7],v.billing_day??null,res.locals.user.id]);await client.query('INSERT INTO contract_terms(contract_id,start_date,end_date,initial_end_date,notice_period,notice_unit,renewal_rule,notice_rule,notice_day) VALUES($1,$2,$3,$3,$4,$5,$6,$7,$8)',[rows[0].id,v.start_date,v.end_date,v.notice_period,v.notice_unit,v.renewal_rule,v.notice_rule??'relative',v.notice_day??null]);await syncContractEnds(client,todayBerlin());await syncReminders(client,todayBerlin());await syncDuePayments(client);await client.query('COMMIT');res.status(201).json(rows[0]);}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
});
// Cancellation records the next legally reachable end without rewriting initial terms.
app.post('/api/contracts/:id/cancel',async(req,res)=>{
 if(!z.uuid().safeParse(req.params.id).success){res.status(400).json({error:'Die Vertrags-ID ist ungültig.'});return;}
 const client=await pool.connect();
 try{
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(907532)');
  const {rows}=await client.query('SELECT c.*,t.start_date,t.end_date,t.initial_end_date,t.notice_period,t.notice_unit,t.renewal_rule,t.notice_rule,t.notice_day FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.id=$1 AND c.user_id=$2 FOR UPDATE OF c,t',[req.params.id,res.locals.user.id]);
  if(!rows.length){await client.query('ROLLBACK');res.status(404).json({error:'Dieser Vertrag wurde nicht gefunden.'});return;}
  const row=rows[0],today=todayBerlin();
  if(row.status!=='active'){await client.query('ROLLBACK');res.status(409).json({error:'Dieser Vertrag ist bereits gekündigt oder inaktiv.'});return;}
  if(row.renewal_rule==='none'&&row.end_date<=today){await client.query('ROLLBACK');res.status(409).json({error:'Dieser Vertrag ist bereits beendet.'});return;}
  const end=cancellationInfo(row,today).cancellation_end_date;
  await client.query("UPDATE contracts SET status='cancelled',cancellation_effective_date=$2 WHERE id=$1 AND user_id=$3",[row.id,end,res.locals.user.id]);
  await client.query('UPDATE contract_terms SET initial_end_date=COALESCE(initial_end_date,end_date),end_date=$2 WHERE contract_id=$1',[row.id,end]);
  await client.query("DELETE FROM reminders WHERE contract_id=$1 AND sent_at IS NULL",[row.id]);
  await syncDuePayments(client,today);await client.query('COMMIT');
  res.json({id:row.id,cancellation_effective_date:end});
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.put('/api/contracts/:id',async(req,res)=>{
 if(!z.uuid().safeParse(req.params.id).success){res.status(400).json({error:'Die Vertrags-ID ist ungültig.'});return;}
 const parsed=input.safeParse(req.body);
 if(!parsed.success){res.status(400).json({error:'Bitte prüfe die Vertragsdaten.',details:parsed.error.issues.map(i=>i.message)});return;}
 const v=parsed.data;
 const client=await pool.connect();
 try{
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(907532)');
  const existing=await client.query('SELECT c.status,t.end_date FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.id=$1 AND c.user_id=$2 FOR UPDATE OF c,t',[req.params.id,res.locals.user.id]);
  if(!existing.rows.length){await client.query('ROLLBACK');res.status(404).json({error:'Vertrag nicht gefunden.'});return;}
  if(existing.rows[0]&&existing.rows[0].status!=='active'&&existing.rows[0].end_date!==v.end_date){await client.query('ROLLBACK');res.status(409).json({error:'Das Enddatum eines gekündigten oder inaktiven Vertrags ist festgelegt und kann nicht geändert werden.'});return;}
  const updated=await client.query('UPDATE contracts SET name=$1,provider=$2,price_cents=$3,billing_interval=$4,category=$5,reminder_days=COALESCE($7::int[],reminder_days),billing_day=CASE WHEN $9 THEN $8::int ELSE billing_day END WHERE id=$6 AND user_id=$10 RETURNING id',[v.name,v.provider,v.price_cents,v.billing_interval,v.category,req.params.id,v.reminder_days??null,v.billing_day??null,v.billing_day!==undefined,res.locals.user.id]);
  if(!updated.rowCount){await client.query('ROLLBACK');res.status(404).json({error:'Der Vertrag wurde nicht gefunden. Bitte lade die Übersicht neu.'});return;}
  const terms=await client.query('UPDATE contract_terms SET initial_end_date=CASE WHEN end_date IS DISTINCT FROM $2::date OR renewal_rule IS DISTINCT FROM $5::text THEN $2::date ELSE COALESCE(initial_end_date,end_date) END,start_date=$1,end_date=$2,notice_period=$3,notice_unit=$4,renewal_rule=$5,notice_rule=COALESCE($7,notice_rule),notice_day=CASE WHEN $9 THEN $8::int ELSE notice_day END WHERE contract_id=$6',[v.start_date,v.end_date,v.notice_period,v.notice_unit,v.renewal_rule,req.params.id,v.notice_rule??null,v.notice_day??null,v.notice_day!==undefined]);
  if(terms.rowCount!==1)throw new Error('Die Vertragsbedingungen fehlen.');
  await syncContractEnds(client,todayBerlin());await syncReminders(client,todayBerlin());await syncDuePayments(client);
  await client.query('COMMIT');
  res.json(updated.rows[0]);
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.use((error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{console.error(error);res.status(error instanceof SyntaxError?400:503).json({error:error instanceof SyntaxError?'Die Anfrage enthält ungültiges JSON.':'Daten konnten nicht geladen oder gespeichert werden. Bitte prüfe die PostgreSQL-Verbindung und die Datenbank-Einrichtung.'});});
app.listen(Number(process.env.PORT)||3001,'127.0.0.1',()=>console.log('API: http://127.0.0.1:3001'));


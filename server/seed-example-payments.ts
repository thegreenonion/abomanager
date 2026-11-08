import {pool} from './db.ts';
import {paymentAt,todayBerlin} from './dates.ts';
const client=await pool.connect();
try{
 await client.query('BEGIN');
 const today=todayBerlin();
 const {rows}=await client.query("SELECT c.id,c.name,c.price_cents,c.billing_interval,c.billing_day,c.status,t.start_date,t.end_date,t.renewal_rule FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE t.start_date<$1 AND c.name NOT ILIKE '%1password%' AND c.provider NOT ILIKE '%1password%' ORDER BY c.id FOR UPDATE OF c",[today]);
 let total=0;
 for(const contract of rows){

  let inserted=0;
  for(let index=0;;index++){
   const due=paymentAt(contract.start_date,contract.billing_interval,index,contract.billing_day);
   if(due>today||((contract.renewal_rule==='none'||contract.status!=='active')&&due>=contract.end_date))break;
   const result=await client.query("INSERT INTO payments(contract_id,amount_cents,due_date,paid_at,is_example,period_start_date) SELECT $1,$2,$3::date,$3::date::timestamp AT TIME ZONE 'Europe/Berlin',true,$3::date WHERE NOT EXISTS(SELECT 1 FROM payments WHERE contract_id=$1 AND due_date=$3::date) RETURNING id",[contract.id,contract.price_cents,due]);
   inserted+=result.rowCount??0;
  }
  total+=inserted;console.log(`${contract.name}: ${inserted} Beispielzahlungen ergänzt.`);
 }
 await client.query('COMMIT');
 console.log(`Insgesamt ${total} neue Beispielzahlungen. Vorhandene Buchungen und zukünftige Verträge bleiben unverändert.`);
}catch(error){await client.query('ROLLBACK');console.error('Beispielzahlungen konnten nicht angelegt werden:',error);process.exitCode=1;}finally{client.release();await pool.end();}

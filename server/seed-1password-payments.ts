import {pool} from './db.ts';
import {paymentAt,todayBerlin} from './dates.ts';
const client=await pool.connect();
try{
 await client.query('BEGIN');
 const {rows}=await client.query("SELECT c.id,c.name,c.price_cents,c.billing_interval,c.billing_day,c.status,t.start_date,t.end_date,t.renewal_rule FROM contracts c JOIN contract_terms t ON t.contract_id=c.id WHERE c.name ILIKE '%1password%' OR c.provider ILIKE '%1password%' FOR UPDATE OF c");
 if(rows.length!==1)throw new Error('Es muss genau ein 1Password-Vertrag vorhanden sein.');
 const contract=rows[0],today=todayBerlin();

 let inserted=0;
 for(let index=0;;index++){
  const due=paymentAt(contract.start_date,contract.billing_interval,index,contract.billing_day);
  if(due>today||((contract.renewal_rule==='none'||contract.status!=='active')&&due>=contract.end_date))break;
  const result=await client.query("INSERT INTO payments(contract_id,amount_cents,due_date,paid_at,is_example,period_start_date) SELECT $1,$2,$3::date,$3::date::timestamp AT TIME ZONE 'Europe/Berlin',true,$3::date WHERE NOT EXISTS(SELECT 1 FROM payments WHERE contract_id=$1 AND due_date=$3::date) RETURNING due_date,amount_cents",[contract.id,contract.price_cents,due]);
  if(result.rowCount){inserted++;console.log(`Beispielzahlung: ${due}, ${contract.price_cents} Cent`);}
 }
 await client.query('COMMIT');
 console.log(`${contract.name}: ${inserted} Beispielzahlung(en) ergänzt; vorhandene Buchungen unverändert.`);
}catch(error){await client.query('ROLLBACK');console.error('Beispielzahlungen konnten nicht angelegt werden:',error);process.exitCode=1;}finally{client.release();await pool.end();}

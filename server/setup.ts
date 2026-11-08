import { readFile } from 'node:fs/promises';
import {pool} from './db.ts';
import {addDays,todayBerlin} from './dates.ts';
import {migratePaymentPeriods} from './billing-migration.ts';
const client=await pool.connect();
try {
 await client.query('BEGIN');
 await client.query("SELECT pg_advisory_xact_lock(907531)");
 await client.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
 await migratePaymentPeriods(client);
 const {rows}=await client.query('SELECT count(*)::int AS count FROM contracts');
 if(rows[0].count===0){
 const examples=[['Spotify Premium','Spotify',1099,'monthly','Entertainment',20],['Netflix Standard','Netflix',1399,'monthly','Entertainment',45],['Creative Cloud','Adobe',2379,'monthly','Software',12],['iCloud+ 200 GB','Apple',299,'monthly','Cloud & Speicher',70],['Deutschlandticket','BVG',6300,'monthly','Mobilität',24],['Fitnessstudio','Urban Sports Club',6900,'monthly','Gesundheit',90],['Internet Zuhause','Telekom',3995,'monthly','Internet & Mobilfunk',110],['1Password Individual','1Password',3590,'yearly','Software',150]] as const;
 for(const [name,provider,price,interval,category,days] of examples){
 const inserted=await client.query('INSERT INTO contracts(name,provider,price_cents,billing_interval,category) VALUES($1,$2,$3,$4,$5) RETURNING id',[name,provider,price,interval,category]);
 await client.query("INSERT INTO contract_terms(contract_id,start_date,end_date,notice_period,notice_unit,renewal_rule) VALUES($1,$2,$3,$4,'days',$5)",[inserted.rows[0].id,addDays(todayBerlin(),-120),addDays(todayBerlin(),days),name==='Creative Cloud'?7:14,interval==='yearly'?'yearly':'monthly']);
 }
 console.log('8 Beispieldatensätze angelegt.');
 }else console.log('Vorhandene Daten bleiben erhalten.');
 await client.query('COMMIT');
}catch(error){await client.query('ROLLBACK');console.error('Datenbank-Einrichtung fehlgeschlagen:',error);process.exitCode=1;}finally{client.release();await pool.end();}

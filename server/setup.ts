import { readFile } from 'node:fs/promises';
import {pool} from './db.ts';
import {syncContractEnds} from './contract-lifecycle.ts';
import {todayBerlin} from './dates.ts';
const client=await pool.connect();
try {
 await client.query('BEGIN');
 await client.query("SELECT pg_advisory_xact_lock(907532)");
 await client.query("SELECT pg_advisory_xact_lock(907531)");
 await client.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
 await syncContractEnds(client,todayBerlin());
 console.log('Datenbankstruktur eingerichtet. Es werden keine Beispieldaten angelegt.');
 await client.query('COMMIT');
}catch(error){await client.query('ROLLBACK');console.error('Datenbank-Einrichtung fehlgeschlagen:',error);process.exitCode=1;}finally{client.release();await pool.end();}

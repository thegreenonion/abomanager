import type {PoolClient} from 'pg';
import {currentTerm} from './dates.ts';

// Call inside the payment transaction, serialized with contract edits/cancellations.
export async function syncContractEnds(client:Pick<PoolClient,'query'>,today:string){
 const predicate="c.status='active' AND t.renewal_rule<>'none' AND t.end_date<=$1";
 const check=await client.query(`SELECT EXISTS(SELECT 1 FROM contract_terms t JOIN contracts c ON c.id=t.contract_id WHERE ${predicate}) AS pending`,[today]);
 if(!check.rows[0].pending)return;
 await client.query('SELECT pg_advisory_xact_lock(907532)');
 const {rows}=await client.query(`SELECT t.* FROM contract_terms t JOIN contracts c ON c.id=t.contract_id WHERE ${predicate} FOR UPDATE OF t,c`,[today]);
 for(const row of rows){
  await client.query('UPDATE contract_terms SET initial_end_date=COALESCE(initial_end_date,end_date),end_date=$2 WHERE id=$1',[row.id,currentTerm(row,today)]);
 }
}

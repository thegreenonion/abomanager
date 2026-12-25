import {pool} from './db.ts';
import {hashPassword} from './auth.ts';
// Administrative local command only. Password is read from stdin, never from argv.
const username=process.argv[2]?.trim();
try{
 if(!username||username.length>100)throw new Error('Aufruf: npm run user:set -- BENUTZERNAME (Passwort über stdin eingeben)');
 let password='';for await(const chunk of process.stdin)password+=chunk;
 password=password.replace(/\r?\n$/,'');
 if(password.length<12||password.length>1024)throw new Error('Das Passwort muss 12 bis 1024 Zeichen enthalten.');
 const client=await pool.connect();
 try{await client.query('BEGIN');
 const user=await client.query('INSERT INTO users(username,password_hash) VALUES($1,$2) ON CONFLICT(username) DO UPDATE SET password_hash=EXCLUDED.password_hash RETURNING id',[username,await hashPassword(password)]);
 await client.query('DELETE FROM sessions WHERE user_id=$1',[user.rows[0].id]);
 await client.query('COMMIT');}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}console.log('Benutzer gespeichert. Bestehende Sitzungen wurden beendet.');
}catch(error){console.error(error instanceof Error?error.message:error);process.exitCode=1;}finally{await pool.end();}

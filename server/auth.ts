import {randomBytes,scrypt as derive,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import type {Express,Request} from 'express';
import {pool} from './db.ts';
const scrypt=promisify(derive);
export async function hashPassword(password:string){const salt=randomBytes(16).toString('hex');return salt+':'+(await scrypt(password,salt,64) as Buffer).toString('hex');}
export async function verifyPassword(password:string,stored:string){const [salt,key]=stored.split(':');const actual=await scrypt(password,salt||'disabled',64) as Buffer;const expected=Buffer.from(key||'','hex');return expected.length===actual.length&&timingSafeEqual(actual,expected);}
const digest=(token:string)=>createHash('sha256').update(token).digest('hex');
const cookieName='abomanager_session';
const token=(req:Request)=>req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
const cookieOptions={httpOnly:true,sameSite:'lax' as const,secure:process.env.SESSION_COOKIE_SECURE==='true',path:'/'};
export function installAuth(app:Express){
 const attempts=new Map<string,{count:number,until:number}>();
 const registrations=new Map<string,{count:number,until:number}>();
 app.use('/api', (req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  if(!['GET','HEAD','OPTIONS'].includes(req.method)){
   const origin=req.get('origin');
   if(req.get('sec-fetch-site')==='cross-site'||(origin&&new URL(origin).host!==req.get('host'))){res.status(403).json({error:'Diese Anfrage stammt nicht von dieser Anwendung.'});return;}
  }
  next();
 });
 app.post('/api/auth/register',async(req,res)=>{
  const now=Date.now(),ip=req.ip||'unknown';
  for(const [key,value] of registrations)if(value.until<=now)registrations.delete(key);
  const attempt=registrations.get(ip);
  if(attempt&&attempt.count>=10){res.status(429).json({error:'Zu viele Registrierungsversuche. Bitte in 15 Minuten erneut versuchen.'});return;}
  registrations.set(ip,{count:(attempt?.count??0)+1,until:attempt?.until??now+900000});
  const {username,password}=req.body??{};
  if(typeof username!=='string'||!username.trim()||username.trim().length>100){res.status(400).json({error:'Bitte einen Benutzernamen mit 1 bis 100 Zeichen eingeben.'});return;}
  if(typeof password!=='string'||password.length<8||password.length>1024||!password.trim()){res.status(400).json({error:'Das Passwort muss 8 bis 1024 Zeichen enthalten.'});return;}
  const passwordHash=await hashPassword(password);
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const user=(await client.query('INSERT INTO users(username,password_hash) VALUES($1,$2) RETURNING id,username',[username.trim(),passwordHash])).rows[0];
   const secret=randomBytes(32).toString('hex');
   await client.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",[digest(secret),user.id]);
   await client.query('DELETE FROM sessions WHERE token_hash=$1',[digest(token(req))]);
   await client.query('COMMIT');
   res.cookie(cookieName,secret,{...cookieOptions,maxAge:7*86400000});res.status(201).json({user});
  }catch(error){
   await client.query('ROLLBACK');
   if((error as {code?:string}).code==='23505'){res.status(409).json({error:'Dieser Benutzername ist bereits vergeben. Bitte wähle einen anderen.'});return;}
   throw error;
  }finally{client.release();}
 });
 app.post('/api/auth/login',async(req,res)=>{
  const ip=req.ip||'unknown',now=Date.now();
  for(const [key,value] of attempts)if(value.until<=now)attempts.delete(key);
  const attempt=attempts.get(ip);
  if(attempt&&attempt.count>=10){res.status(429).json({error:'Zu viele Anmeldeversuche. Bitte in 15 Minuten erneut versuchen.'});return;}
  const {username,password}=req.body??{};
  if(typeof username!=='string'||typeof password!=='string'||username.length>100||password.length>1024){res.status(400).json({error:'Bitte Benutzername und Passwort eingeben.'});return;}
  const user=(await pool.query('SELECT * FROM users WHERE username=$1',[username.trim()])).rows[0];
  const valid=await verifyPassword(password,user?.password_hash||'disabled');
  if(!user||!valid){attempts.set(ip,{count:(attempt?.count??0)+1,until:attempt?.until??now+900000});res.status(401).json({error:'Benutzername oder Passwort ist falsch.'});return;}
  attempts.delete(ip);
  await pool.query('DELETE FROM sessions WHERE token_hash=$1 OR expires_at<=now()',[digest(token(req))]);
  const secret=randomBytes(32).toString('hex');
  await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",[digest(secret),user.id]);
  res.cookie(cookieName,secret,{...cookieOptions,maxAge:7*86400000});res.json({user:{id:user.id,username:user.username}});
 });
 app.get('/api/auth/session',async(req,res)=>{const user=await sessionUser(req);res.json({user});});
 app.post('/api/auth/logout',async(req,res)=>{await pool.query('DELETE FROM sessions WHERE token_hash=$1',[digest(token(req))]);res.clearCookie(cookieName,cookieOptions);res.json({ok:true});});
 app.use('/api',async(req,res,next)=>{const user=await sessionUser(req);if(!user){res.status(401).json({error:'Bitte melde dich an, um deine Verträge zu sehen.'});return;}res.locals.user=user;next();});
}
async function sessionUser(req:Request){return (await pool.query('SELECT u.id,u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',[digest(token(req))])).rows[0]??null;}

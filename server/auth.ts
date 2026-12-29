import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { database } from './database.ts';
const scrypt=promisify(scryptCallback);
export const hashToken=(token:string)=>createHash('sha256').update(token).digest('hex');
export async function hashPassword(password:string){const salt=randomBytes(16).toString('hex');return `${salt}:${(await scrypt(password,salt,64) as Buffer).toString('hex')}`;}
export async function verifyPassword(password:string,hash:string){const [salt,key]=hash.split(':');const actual=await scrypt(password,salt,64) as Buffer,expected=Buffer.from(key,'hex');return expected.length===actual.length&&timingSafeEqual(expected,actual);}
export async function initializeOwner(){
 const existing=await database().query('SELECT id FROM structor.owners LIMIT 1');if(existing.rowCount)return;
 const password=process.env.OWNER_PASSWORD;if(!password||password.length<16)throw new Error('Set a separate OWNER_PASSWORD of at least 16 characters.');
 await database().query('INSERT INTO structor.owners(id,password_hash) VALUES($1,$2) ON CONFLICT DO NOTHING',[randomUUID(),await hashPassword(password)]);
}
export async function currentOwner(req:IncomingMessage){
 const token=req.headers.cookie?.split(';').map(c=>c.trim()).find(c=>c.startsWith('structor_session='))?.slice('structor_session='.length);
 if(!token)return null;
 const result=await database().query('SELECT owner_id FROM structor.sessions WHERE token_hash=$1 AND expires_at>now()',[hashToken(token)]);return result.rows[0]?.owner_id as string|undefined??null;
}
export function sessionCookie(res:ServerResponse,token:string,maxAge=86400){res.setHeader('Set-Cookie',`structor_session=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${maxAge}`);}
const attempts=new Map<string,{count:number;since:number}>();
export async function login(req:IncomingMessage,res:ServerResponse,password:string){
 const address=req.socket.remoteAddress??'local',entry=attempts.get(address);if(entry&&Date.now()-entry.since<600000&&entry.count>=10)return false;
 const owner=(await database().query('SELECT id,password_hash FROM structor.owners LIMIT 1')).rows[0];
 if(!owner||!await verifyPassword(password,owner.password_hash)){if(!entry||Date.now()-entry.since>=600000)attempts.set(address,{count:1,since:Date.now()});else entry.count++;return false;}
 attempts.delete(address);const token=randomBytes(32).toString('base64url');
 await database().query('DELETE FROM structor.sessions WHERE expires_at<now()');
 await database().query("INSERT INTO structor.sessions(token_hash,owner_id,expires_at) VALUES($1,$2,now()+interval '1 day')",[hashToken(token),owner.id]);sessionCookie(res,token);return true;
}
export async function logout(req:IncomingMessage,res:ServerResponse){const token=req.headers.cookie?.match(/(?:^|;\s*)structor_session=([^;]+)/)?.[1];if(token)await database().query('DELETE FROM structor.sessions WHERE token_hash=$1',[hashToken(token)]);sessionCookie(res,'',0);}

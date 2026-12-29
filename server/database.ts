import { Pool, type PoolClient } from 'pg';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';

export function databaseConfig(env:NodeJS.ProcessEnv=process.env) {
 const raw=env.DATABASE_URL?.trim();
 if(!raw||raw.includes('YOUR_')||raw.includes('[YOUR-'))throw new Error('Set DATABASE_URL to your Supabase session-pooler URI in .env.');
 const url=new URL(raw);
 if(!['postgres:','postgresql:'].includes(url.protocol))throw new Error('DATABASE_URL must be a PostgreSQL URI.');
 const local=['localhost','127.0.0.1','::1','[::1]'].includes(url.hostname);
 // Configure TLS here so connection-string options cannot disable certificate checks.
 for(const key of ['sslmode','sslcert','sslkey','sslrootcert'])url.searchParams.delete(key);
 const supabase=url.hostname.endsWith('.supabase.com')||url.hostname.endsWith('.supabase.co');
 return {connectionString:url.toString(),ssl:local?false as const:{rejectUnauthorized:true,...(supabase?{ca:readFileSync(new URL('./certs/supabase-ca.crt',import.meta.url),'utf8')}:{})},max:5,connectionTimeoutMillis:10000,idleTimeoutMillis:30000};
}
let pool:Pool|undefined;
export function database(){
 if(!pool){pool=new Pool(databaseConfig());pool.on('error',()=>console.error('An idle database connection closed.'));}
 return pool;
}
export async function transaction<T>(work:(client:PoolClient)=>Promise<T>):Promise<T>{
 const client=await database().connect();
 try {await client.query('BEGIN');const value=await work(client);await client.query('COMMIT');return value;}
 catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
export async function migrate(){
 await database().query('SELECT 1');
 await transaction(async client=>{
  const schema=await client.query("SELECT 1 FROM information_schema.schemata WHERE schema_name='structor'");
  if(!schema.rowCount)await client.query('CREATE SCHEMA structor');
  await client.query('CREATE TABLE IF NOT EXISTS structor.migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  await client.query('LOCK TABLE structor.migrations IN EXCLUSIVE MODE');
  const exists=await client.query('SELECT version FROM structor.migrations WHERE version=1');
  if(!exists.rowCount){await client.query(await readFile(new URL('./migrations/001_projects.sql',import.meta.url),'utf8'));await client.query('INSERT INTO structor.migrations(version) VALUES(1)');}
 });
}
export async function closeDatabase(){await pool?.end();pool=undefined;}

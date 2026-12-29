// One-time setup using the user's existing authenticated Supabase CLI session.
// Secrets are written only to .env and a short-lived SQL file, never stdout/argv.
import { readFile, writeFile, mkdir, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const ref=(await readFile('supabase/.temp/project-ref','utf8')).trim();
if(ref!=='oquarwdmxcoxmjwmfhup')throw new Error('Expected the linked Structor project. No changes made.');
let env=await readFile('.env','utf8').catch(()=> '');
if(/^DATABASE_URL=\S+/m.test(env))throw new Error('DATABASE_URL already exists. Preserved it; use db:check to verify.');
const password=randomBytes(32).toString('hex'),role='structor_runtime';
const migration=await readFile('server/migrations/001_projects.sql','utf8');
const temp=await mkdtemp(join(tmpdir(),'structor-db-'));
try {
 const sql=`BEGIN;
 CREATE SCHEMA IF NOT EXISTS structor;
 CREATE TABLE IF NOT EXISTS structor.migrations(version integer PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT now());
 LOCK TABLE structor.migrations IN EXCLUSIVE MODE;
 ${migration}
 INSERT INTO structor.migrations(version) VALUES(1);
 CREATE ROLE ${role} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
 GRANT CONNECT ON DATABASE postgres TO ${role};
 GRANT USAGE,CREATE ON SCHEMA structor TO ${role};
 GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA structor TO ${role};
 COMMIT;`;
 const file=join(temp,'setup.sql');await writeFile(file,sql,{mode:0o600});
 const result=spawnSync('supabase',['db','query','--linked','--file',file],{encoding:'utf8',windowsHide:true});
 if(result.status!==0)throw new Error('Supabase setup failed. No credentials were printed. Check CLI access and whether setup already ran.');
 const url=new URL((await readFile('supabase/.temp/pooler-url','utf8')).trim());
 url.username=`${role}.${ref}`;url.password=password;
 const line=`DATABASE_URL=${url.toString()}`;
 env=/^DATABASE_URL=.*$/m.test(env)?env.replace(/^DATABASE_URL=.*$/m,()=>line):`${env}\n${line}\n`;
 await writeFile('.env',env,{mode:0o600});
 console.log('Structor Supabase schema and dedicated login created. DATABASE_URL saved privately to .env.');
}finally{await rm(temp,{recursive:true,force:true});}

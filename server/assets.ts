import { mkdir, open, rename, unlink, readFile, readdir, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { database } from './database.ts';
import { HttpError } from './projects.ts';
const directory=resolve('data/assets');
export async function uploadAsset(req:IncomingMessage,projectId:string){
 await mkdir(directory,{recursive:true});const id=randomUUID(),staged=join(directory,`${id}.staged`),final=join(directory,id),hash=createHash('sha256');
 let size=0,moved=false;const file=await open(staged,'wx');
 try {
  for await(const chunk of req){const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=bytes.length;if(size>20*1024*1024)throw new HttpError(413,'Attachments must be smaller than 20 MB.');hash.update(bytes);let offset=0;while(offset<bytes.length){const written=await file.write(bytes,offset,bytes.length-offset);if(!written.bytesWritten)throw new Error('Attachment could not be written.');offset+=written.bytesWritten;}}
  await file.close();await rename(staged,final);moved=true;
  const originalName=decodeURIComponent(String(req.headers['x-file-name']??'attachment')).slice(0,200),mediaType=String(req.headers['content-type']??'application/octet-stream').slice(0,100);
  await database().query('INSERT INTO structor.assets(id,project_id,storage_key,original_name,media_type,size,checksum) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,projectId,id,originalName,mediaType,size,hash.digest('hex')]);return {id,name:originalName,size,message:'Saved as an attachment. Drawing geometry has not been parsed.'};
 }catch(error){
  await file.close().catch(()=>{});
  if(!moved)await unlink(staged).catch(()=>{});
  else {
   // A lost connection can make the metadata commit outcome uncertain. Keep the
   // file unless a fresh query proves that no committed asset references it.
   const exists=await database().query('SELECT 1 FROM structor.assets WHERE id=$1',[id]).catch(()=>null);
   if(exists&&exists.rowCount===0)await unlink(final).catch(()=>{});
  }
  throw error;
 }
}
export async function downloadAsset(projectId:string,id:string){
 const row=(await database().query('SELECT * FROM structor.assets WHERE project_id=$1 AND id=$2',[projectId,id])).rows[0];if(!row)throw new HttpError(404,'Attachment not found.');
 if(!/^[0-9a-f-]{36}$/.test(row.storage_key))throw new HttpError(500,'Attachment is unavailable.');
 const bytes=await readFile(join(directory,row.storage_key)).catch(()=>{throw new HttpError(503,'Attachment file is unavailable. Restore it from backup before downloading.');});
 if(bytes.length!==row.size||createHash('sha256').update(bytes).digest('hex')!==row.checksum)throw new HttpError(503,'Attachment integrity could not be verified. Restore it from backup before downloading.');
 return {row,bytes};
}
export async function cleanupAbandonedAssets(now=Date.now()){
 await mkdir(directory,{recursive:true});let removed=0;
 for(const name of await readdir(directory)){
  if(!/^[0-9a-f-]{36}(?:\.staged)?$/.test(name))continue;
  const path=join(directory,name),info=await stat(path);if(!info.isFile()||now-info.mtimeMs<24*60*60*1000)continue;
  if(name.endsWith('.staged')){await unlink(path);removed++;continue;}
  const referenced=await database().query('SELECT 1 FROM structor.assets WHERE storage_key=$1',[name]);
  if(!referenced.rowCount){await unlink(path);removed++;}
 }
 return removed;
}

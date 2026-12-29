import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root=fileURLToPath(new URL('../references/designs/',import.meta.url)),assetRoot=resolve(root,'assets');
const manifest=JSON.parse(await readFile(resolve(root,'sources.json'),'utf8'));
await mkdir(assetRoot,{recursive:true});
const results=[];let blocked=false;
const validImage=data=>data.subarray(0,3).equals(Buffer.from([255,216,255]))||data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||/^GIF8[79]a/.test(data.subarray(0,6).toString('ascii'));
for(const source of manifest.sources){
 if(blocked){results.push({id:source.id,status:'not-attempted',reason:'Outbound access was blocked.'});continue;}
 try{
  if(basename(source.localFile)!==source.localFile)throw new Error('Invalid local filename.');
  const url=new URL(source.assetUrl);if(url.protocol!=='https:'||url.hostname!=='upload.wikimedia.org')throw new Error('Download host is not allowed.');
  const path=resolve(assetRoot,source.localFile);
  let data;try{data=await readFile(path);if(!validImage(data))throw new Error('Existing file is not a supported image.');}catch(error){
   if(error.code!=='ENOENT')throw error;
   const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000),headers:{'User-Agent':'StructorDesignReferenceCollector/1.0 (local reference research)'}});
   if(!response.ok)throw new Error(`HTTP ${response.status}`);
   if(!/^image\/(jpeg|png|gif)(?:;|$)/i.test(response.headers.get('content-type')??''))throw new Error('Expected a JPEG, PNG or GIF image.');
   if(Number(response.headers.get('content-length'))>5000000)throw new Error('Image exceeds 5 MB.');
   const chunks=[];let bytes=0;for await(const chunk of response.body){bytes+=chunk.length;if(bytes>5000000){await response.body.cancel().catch(()=>{});throw new Error('Image exceeds 5 MB.');}chunks.push(chunk);}
   data=Buffer.concat(chunks);if(!validImage(data))throw new Error('Image signature was invalid.');
   await writeFile(path,data,{flag:'wx'});
  }
  results.push({id:source.id,status:'available',file:`assets/${source.localFile}`,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
  console.log(`${source.id}: available locally (${data.length} bytes)`);
 }catch(error){
  const code=error.cause?.code??error.code;blocked=code==='EACCES'||code==='EPERM';
  const reason=blocked?`Outbound network access blocked (${code}). Run from a regular local terminal with network access.`:error.message;
  results.push({id:source.id,status:'failed',reason});console.error(`${source.id}: ${reason}`);process.exitCode=1;
 }
}
await writeFile(resolve(root,'download-report.json'),JSON.stringify({checkedAt:new Date().toISOString(),results},null,2)+'\n');

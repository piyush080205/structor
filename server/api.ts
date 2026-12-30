import { createServer, type IncomingMessage } from 'node:http';
import { z } from 'zod';
import { database, migrate } from './database.ts';
import { currentOwner, initializeOwner, login, logout } from './auth.ts';
import { acceptProposal, createProject, createProposal, HttpError, ownedProject, restoreRevision, projectRevision } from './projects.ts';
import { importLegacy, validateModel } from '../src/buildingModel.ts';
import { parseProject } from '../src/projectEdits.ts';
import { generate } from '../src/engine.ts';
import { briefSchema } from '../src/model.ts';
import { startInstruction, cancelInstruction, answerInstruction, retryInstruction } from './instructions.ts';
import { uploadAsset, downloadAsset, cleanupAbandonedAssets } from './assets.ts';
import { createPlanningAssistant, planningErrorMessage, planningQuestionSchema } from './planningAssistant.ts';
import { AgentError } from './agent.ts';
const planningAssistant=createPlanningAssistant({key:process.env.GROQ_API_KEY,model:process.env.GROQ_MODEL||'openai/gpt-oss-120b'});
const uuid=z.string().uuid();
let ready=false;
try{await migrate();await initializeOwner();await database().query("UPDATE structor.jobs SET status='interrupted',updated_at=now() WHERE status IN ('queued','running')");ready=true;console.log('Database ready. Owner sessions enabled.');await cleanupAbandonedAssets().catch(()=>console.error('Abandoned attachment cleanup could not finish. Existing files were preserved.'));}
catch(error){console.error(`Database unavailable (${(error as {code?:string}).code??'CONFIGURATION'}). Configure .env and restart.`);}
async function json(req:IncomingMessage){
 if(!req.headers['content-type']?.startsWith('application/json'))throw new HttpError(415,'JSON is required.');
 let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>8*1024*1024)throw new HttpError(413,'This request is too large.');}
 try{return JSON.parse(body);}catch{throw new HttpError(400,'The request is not valid JSON.');}
}
export const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json');
 const reply=(status:number,body:unknown)=>{res.writeHead(status);res.end(JSON.stringify(body));};
 const origin=req.headers.origin,origins=['http://127.0.0.1:5173','http://localhost:5173','http://127.0.0.1:4173','http://localhost:4173'];
 if(origin&&!origins.includes(origin)){reply(403,{message:'Open Structor from its local address.'});return;}
 if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Credentials','true');res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type, X-File-Name');}
 if(req.method==='OPTIONS'){reply(204,null);return;}
 if(req.method!=='GET'&&!origin){reply(403,{message:'A local application origin is required.'});return;}
 const path=new URL(req.url??'/','http://127.0.0.1').pathname;
 if(path==='/api/health'){reply(200,{configured:!!process.env.GROQ_API_KEY,databaseReady:ready,mode:'persistent-revisions',legalRulesVerified:false});return;}
 try{
  if(!ready)throw new HttpError(503,'Project storage is unavailable. Check the server connection settings and restart.');
  if(path==='/api/session/login'&&req.method==='POST'){const body=z.object({password:z.string().max(512)}).strict().parse(await json(req));if(!await login(req,res,body.password))throw new HttpError(401,'Sign-in failed. Check your password or wait before trying again.');reply(200,{signedIn:true});return;}
  const owner=await currentOwner(req);
  if(path==='/api/session'&&req.method==='GET'){reply(200,{signedIn:!!owner});return;}
  if(!owner)throw new HttpError(401,'Sign in to open your projects.');
  if(path==='/api/session/logout'&&req.method==='POST'){await logout(req,res);reply(200,{signedIn:false});return;}
  if(path==='/api/projects'&&req.method==='GET'){reply(200,(await database().query('SELECT id,name,current_revision,updated_at FROM structor.projects WHERE owner_id=$1 ORDER BY updated_at DESC',[owner])).rows);return;}
  if(path==='/api/projects'&&req.method==='POST'){const brief=briefSchema.parse(await json(req)),model=importLegacy({version:1,brief,proposals:generate(brief),selected:0});for(const key of Object.keys(brief))model.briefValues[key].status='supplied';reply(201,await createProject(owner,model));return;}
  if(path==='/api/projects/import'&&req.method==='POST'){const raw=await json(req);const model=raw?.version===2?validateModel(raw):importLegacy(parseProject(raw));reply(201,await createProject(owner,model));return;}
  if(path==='/api/intent'||path==='/api/suggestions')throw new HttpError(410,'Use project instructions with a saved revision. Client geometry is no longer accepted.');
  const match=path.match(/^\/api\/projects\/([^/]+)(?:\/(.*))?$/);if(!match)throw new HttpError(404,'Not found.');
  const projectId=uuid.parse(match[1]),tail=match[2]??'',project=await ownedProject(owner,projectId);
  if((tail===''||tail==='export')&&req.method==='GET'){reply(200,tail==='export'?project.snapshot:{id:projectId,revisionId:project.current_revision,model:project.snapshot});return;}
  if(tail==='instructions'&&req.method==='POST'){reply(202,await startInstruction(owner,projectId,await json(req)));return;}
  if(tail==='planning-question'&&req.method==='POST'){const b=planningQuestionSchema.parse(await json(req));reply(200,{...await planningAssistant(project.snapshot,b.designId,b.text),revisionId:project.current_revision});return;}
  if(tail==='proposals'&&req.method==='POST'){const b=z.object({baseRevision:uuid,designId:uuid,operations:z.array(z.unknown())}).strict().parse(await json(req));reply(201,await createProposal(owner,projectId,b.baseRevision,b.designId,b.operations));return;}
  if(tail==='revisions'&&req.method==='GET'){reply(200,(await database().query('SELECT id,parent_id,design_id,summary,created_at FROM structor.revisions WHERE project_id=$1 ORDER BY created_at DESC',[projectId])).rows);return;}
  const revisionMatch=tail.match(/^revisions\/([^/]+)(?:\/elements\/([^/]+))?$/);
  if(revisionMatch&&req.method==='GET'){
   const revision=await projectRevision(owner,projectId,uuid.parse(revisionMatch[1]));
   if(revisionMatch[2]){const element=revision.snapshot.elements.find(e=>e.id===uuid.parse(revisionMatch[2]));if(!element)throw new HttpError(404,'Element not found in this revision.');reply(200,{revisionId:revision.id,element});}
   else reply(200,revision);return;
  }
  if(tail==='restore'&&req.method==='POST'){const b=z.object({baseRevision:uuid,target:uuid}).strict().parse(await json(req));reply(200,await restoreRevision(owner,projectId,b.baseRevision,b.target));return;}
  if(tail==='messages'&&req.method==='GET'){reply(200,(await database().query('SELECT role,content,created_at FROM structor.messages WHERE project_id=$1 ORDER BY created_at',[projectId])).rows);return;}
  if(tail==='jobs'&&req.method==='GET'){reply(200,(await database().query('SELECT id,status,progress,input,result,created_at FROM structor.jobs WHERE project_id=$1 ORDER BY created_at DESC LIMIT 30',[projectId])).rows);return;}
  if(tail==='assets'&&req.method==='POST'){reply(201,await uploadAsset(req,projectId));return;}
  if(tail==='assets'&&req.method==='GET'){reply(200,(await database().query('SELECT id,original_name,size,media_type FROM structor.assets WHERE project_id=$1',[projectId])).rows);return;}
  const action=tail.match(/^(proposals|jobs|assets)\/([^/]+)(?:\/(.*))?$/);if(!action)throw new HttpError(404,'Not found.');
  const [,kind,rawId,verb='']=action,id=uuid.parse(rawId);
  if(kind==='proposals'){
   const row=(await database().query('SELECT * FROM structor.proposals WHERE id=$1 AND project_id=$2',[id,projectId])).rows[0];if(!row)throw new HttpError(404,'Proposal not found.');
   if(req.method==='GET'){reply(200,row);return;}
   if(req.method==='POST'&&verb==='accept'){reply(200,await acceptProposal(owner,projectId,id));return;}
   if(req.method==='POST'&&verb==='reject'){const r=await database().query("UPDATE structor.proposals SET status='rejected' WHERE id=$1 AND project_id=$2 AND status='ready' RETURNING id",[id,projectId]);if(!r.rowCount)throw new HttpError(409,'This proposal has already been resolved.');reply(200,{rejected:true});return;}
   if(req.method==='POST'&&verb==='another'){const input=z.object({text:z.string().min(1).max(3000),selectedIds:z.array(uuid),floorId:uuid.optional()}).strict().parse(await json(req));reply(202,await startInstruction(owner,projectId,{...input,baseRevision:project.current_revision,designId:row.design_id}));return;}
  }
  if(kind==='jobs'){
   const row=(await database().query('SELECT * FROM structor.jobs WHERE id=$1 AND project_id=$2',[id,projectId])).rows[0];if(!row)throw new HttpError(404,'Job not found.');
   if(req.method==='GET'){reply(200,row);return;}
   if(req.method==='POST'&&verb==='cancel'){reply(200,await cancelInstruction(owner,projectId,id));return;}
   if(req.method==='POST'&&verb==='answer'){reply(202,await answerInstruction(owner,projectId,id,await json(req)));return;}
   if(req.method==='POST'&&verb==='retry'){reply(202,await retryInstruction(owner,projectId,id));return;}
  }
  if(kind==='assets'&&req.method==='GET'){const {row,bytes}=await downloadAsset(projectId,id);res.setHeader('Content-Type','application/octet-stream');res.setHeader('Content-Disposition',`attachment; filename*=UTF-8''${encodeURIComponent(row.original_name)}`);res.end(bytes);return;}
  throw new HttpError(404,'Not found.');
 }catch(error){
  if(error instanceof HttpError)reply(error.status,{message:error.message});
  else if(error instanceof AgentError)reply(error.status,{message:planningErrorMessage(error)});
  else if(error instanceof z.ZodError)reply(400,{message:'Some values are missing or outside the supported limits.'});
  else if((error as {code?:string}).code){console.error(`Request failed (${(error as {code:string}).code}).`);reply(503,{message:'Project storage is temporarily unavailable. Nothing was accepted. Retry after checking the connection.'});}
  else reply(422,{message:error instanceof Error?error.message:'The change could not be completed.'});
 }
});
server.listen(Number(process.env.API_PORT)||3001,'127.0.0.1',()=>console.log('Structor API listening on loopback.'));

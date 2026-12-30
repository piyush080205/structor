import { z } from 'zod';
import { database, transaction } from './database.ts';
import { createProposal, HttpError, ownedProject, projectRevision } from './projects.ts';
import { assembleInstructionContext, clarificationForSelection, instructionSchema, type InstructionInput } from './instructionContext.ts';
import { createProjectInterpreter, intentQuestion, type ProjectInterpreter } from './projectIntent.ts';
import { messageForDisplay } from '../src/uiCopy.ts';
import type { PoolClient } from 'pg';
const controllers=new Map<string,AbortController>();
const defaultInterpreter=createProjectInterpreter({key:process.env.GROQ_API_KEY,model:process.env.GROQ_MODEL||'openai/gpt-oss-120b'});
type JobResult={status:string;message?:string;question?:string;proposal?:Awaited<ReturnType<typeof createProposal>>;intent?:unknown;code?:string};
async function message(client:PoolClient,projectId:string,revision:string,role:string,content:unknown){await client.query('INSERT INTO structor.messages(id,project_id,revision_id,role,content) VALUES($1,$2,$3,$4,$5)',[crypto.randomUUID(),projectId,revision,role,content]);}
async function audit(client:PoolClient,owner:string,projectId:string,action:string,detail:unknown){await client.query('INSERT INTO structor.audit(id,owner_id,project_id,action,detail) VALUES($1,$2,$3,$4,$5)',[crypto.randomUUID(),owner,projectId,action,detail]);}
export async function startInstruction(owner:string,projectId:string,raw:unknown,interpret:ProjectInterpreter=defaultInterpreter){
 const input=instructionSchema.parse(raw),id=crypto.randomUUID();
 await transaction(async client=>{
  const project=await ownedProject(owner,projectId,client,true);
  if(project.current_revision!==input.baseRevision)throw new HttpError(409,'The project has changed. Reload before requesting a change.');
  assembleInstructionContext(project.snapshot,input);
  await client.query("INSERT INTO structor.jobs(id,project_id,base_revision,status,input) VALUES($1,$2,$3,'queued',$4)",[id,projectId,input.baseRevision,input]);
  await message(client,projectId,input.baseRevision,'user',input);await audit(client,owner,projectId,'instruction_queued',{jobId:id,baseRevision:input.baseRevision,selectedIds:input.selectedIds});
 });
 const controller=new AbortController();controllers.set(id,controller);
 void execute(owner,projectId,id,input,interpret,controller.signal).catch(()=>console.error('A suggestion job was interrupted by a storage failure. Retry it after restarting the service.')).finally(()=>controllers.delete(id));
 return {jobId:id};
}
async function finish(owner:string,projectId:string,id:string,input:InstructionInput,result:JobResult,operations?:Parameters<typeof createProposal>[4]){
 return transaction(async client=>{
  if(operations)await ownedProject(owner,projectId,client,true);
  const row=(await client.query('SELECT status FROM structor.jobs WHERE id=$1 AND project_id=$2 FOR UPDATE',[id,projectId])).rows[0];
  if(row?.status!=='running')return false;
  if(operations)result={...result,proposal:await createProposal(owner,projectId,input.baseRevision,input.designId,operations,client)};
  const status=result.status==='failed'?'failed':'completed';
  await client.query('UPDATE structor.jobs SET status=$2,progress=100,result=$3,updated_at=now() WHERE id=$1',[id,status,result]);
  await message(client,projectId,input.baseRevision,'assistant',result);await audit(client,owner,projectId,'instruction_finished',{jobId:id,status:result.status,proposalId:result.proposal?.id??null});return true;
 });
}
async function execute(owner:string,projectId:string,id:string,input:InstructionInput,interpret:ProjectInterpreter,signal:AbortSignal){
 const started=await database().query("UPDATE structor.jobs SET status='running',progress=10,updated_at=now() WHERE id=$1 AND status='queued' RETURNING id",[id]);if(!started.rowCount)return;
 try{
  const revision=await projectRevision(owner,projectId,input.baseRevision);
  const conversation=(await database().query("SELECT role,content FROM structor.messages WHERE project_id=$1 AND revision_id=$2 AND NOT (role='user' AND content=$3::jsonb) ORDER BY created_at DESC LIMIT 12",[projectId,input.baseRevision,JSON.stringify(input)])).rows.reverse().map(row=>({role:row.role,text:row.content.text??row.content.question??row.content.message??''}));
  const context=assembleInstructionContext(revision.snapshot,input,conversation),question=clarificationForSelection(context);
  if(question){await finish(owner,projectId,id,input,{status:'needs_information',question});return;}
  if(signal.aborted)return;
  await database().query("UPDATE structor.jobs SET progress=30,updated_at=now() WHERE id=$1 AND status='running'",[id]);
  const {intent,operations}=await interpret(context,signal);
  if(signal.aborted)return;
  await database().query("UPDATE structor.jobs SET progress=65,updated_at=now() WHERE id=$1 AND status='running'",[id]);
  if(intent.status==='needs_information'){await finish(owner,projectId,id,input,{status:'needs_information',question:intentQuestion(intent),intent});return;}
  if(intent.status==='unsupported'){await finish(owner,projectId,id,input,{status:'unsupported',message:'This request needs specialist review. For Siliguri rule questions, open Approval documents and choose Ask rulebook AI. Plan changes can include room names and sizes, internal partitions, doors, windows, brief requirements and indicative allowances.',intent});return;}
  await finish(owner,projectId,id,input,{status:'ready',intent},operations);
 }catch(error){
  if(signal.aborted)return;
  const code=error instanceof HttpError&&error.status===409?'REVISION_CONFLICT':(error as {code?:string}).code??'CHANGE_FAILED';
  console.error(`Suggestion job failed (${code}).`);
  await finish(owner,projectId,id,input,{status:'failed',code,message:messageForDisplay(error)});
 }
}
export async function cancelInstruction(owner:string,projectId:string,id:string){
 const result=await transaction(async client=>{
  await ownedProject(owner,projectId,client);
  const row=(await client.query('SELECT status,base_revision FROM structor.jobs WHERE id=$1 AND project_id=$2 FOR UPDATE',[id,projectId])).rows[0];if(!row)throw new HttpError(404,'Job not found.');
  if(!['queued','running'].includes(row.status))return {cancelled:false,status:row.status};
  await client.query("UPDATE structor.jobs SET status='cancelled',result=$2,updated_at=now() WHERE id=$1",[id,{status:'cancelled',message:'Change request cancelled. Your accepted design is unchanged.'}]);
  await audit(client,owner,projectId,'instruction_cancelled',{jobId:id});return {cancelled:true,status:'cancelled'};
 });
 if(result.cancelled)controllers.get(id)?.abort();return result;
}
export async function answerInstruction(owner:string,projectId:string,id:string,raw:unknown,interpret:ProjectInterpreter=defaultInterpreter){
 const answer=z.object({text:z.string().trim().min(1).max(2000),selectedIds:z.array(z.string().uuid()).max(100),floorId:z.string().uuid().optional()}).strict().parse(raw);
 await ownedProject(owner,projectId);const row=(await database().query('SELECT input,status,result FROM structor.jobs WHERE id=$1 AND project_id=$2',[id,projectId])).rows[0];
 if(!row)throw new HttpError(404,'Job not found.');if(row.status!=='completed'||row.result?.status!=='needs_information')throw new HttpError(409,'This request is not waiting for clarification. Submit a new instruction.');
 const input=instructionSchema.parse({...row.input,selectedIds:answer.selectedIds,floorId:answer.floorId??row.input.floorId,text:`${row.input.text}\nClarification: ${answer.text}`});
 return startInstruction(owner,projectId,input,interpret);
}
export async function retryInstruction(owner:string,projectId:string,id:string,interpret:ProjectInterpreter=defaultInterpreter){
 const project=await ownedProject(owner,projectId),row=(await database().query('SELECT input,status FROM structor.jobs WHERE id=$1 AND project_id=$2',[id,projectId])).rows[0];
 if(!row)throw new HttpError(404,'Job not found.');if(!['failed','interrupted','cancelled'].includes(row.status))throw new HttpError(409,'Only interrupted, failed or cancelled requests can be retried.');
 if(row.input.baseRevision!==project.current_revision)throw new HttpError(409,'This request belongs to an older revision. Reload and submit a new instruction.');
 return startInstruction(owner,projectId,row.input,interpret);
}

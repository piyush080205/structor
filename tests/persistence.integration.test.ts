import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, createProposal, acceptProposal, ownedProject, restoreRevision } from '../server/projects.ts';
import { database, closeDatabase, transaction } from '../server/database.ts';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { importLegacy } from '../src/buildingModel.ts';
import { startInstruction, answerInstruction, cancelInstruction, retryInstruction } from '../server/projectJobs.ts';
import { validateProjectIntent, type ProjectInterpreter } from '../server/projectIntent.ts';
import { AgentError } from '../server/agent.ts';
import { uploadAsset, downloadAsset } from '../server/assets.ts';
import { Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
async function completedJob(id:string){
 const deadline=Date.now()+30000;
 while(Date.now()<deadline){const row=(await database().query('SELECT * FROM structor.jobs WHERE id=$1',[id])).rows[0];if(row&&!['queued','running'].includes(row.status))return row;await new Promise(resolve=>setTimeout(resolve,100));}
 throw new Error('The fixture job did not complete within 30 seconds.');
}
test('live Supabase revisions: atomic acceptance, concurrency, idempotency, ownership and restoration',{skip:process.env.RUN_DATABASE_TESTS!=='1'},async()=>{
 const owner=(await database().query('SELECT id FROM structor.owners LIMIT 1')).rows[0]?.id;assert.ok(owner,'Start the API once to initialize its owner.');
 let projectId:string|undefined,assetId:string|undefined;
 try{
  const brief={...defaults,name:'Automated persistence fixture'},model=importLegacy({version:1,brief,proposals:[generate(brief)[0]],selected:0});
  const project=await createProject(owner,model);projectId=project.id;
  const d=model.designs[0],room=model.elements.find(e=>e.type==='room')!;
  const a=await createProposal(owner,project.id,project.revisionId,d.id,[{kind:'rename_room',id:room.id,name:'Family room'}]);
  const b=await createProposal(owner,project.id,project.revisionId,d.id,[{kind:'rename_room',id:room.id,name:'Guest room'}]);
  const results=await Promise.allSettled([acceptProposal(owner,project.id,a.id),acceptProposal(owner,project.id,b.id)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1,results.map(r=>r.status==='rejected'?String(r.reason):'accepted').join('; '));const rejected=results.find(r=>r.status==='rejected');assert.equal(rejected?.status==='rejected'&&(rejected.reason as {status:number}).status,409);
  const winner=results[0].status==='fulfilled'?a:b,accepted=await ownedProject(owner,project.id);
  assert.notEqual(accepted.current_revision,project.revisionId);assert.equal(accepted.snapshot.elements.find(e=>e.id===room.id)?.type,'room');
  assert.equal((await acceptProposal(owner,project.id,winner.id)).duplicate,true);
  assert.equal(Number((await database().query('SELECT count(*) FROM structor.revisions WHERE project_id=$1',[project.id])).rows[0].count),2);
  await assert.rejects(()=>ownedProject(crypto.randomUUID(),project.id),{status:404});
  const restored=await restoreRevision(owner,project.id,accepted.current_revision,project.revisionId);assert.notEqual(restored.revisionId,project.revisionId);
  const reopened=await ownedProject(owner,project.id);assert.equal(reopened.current_revision,restored.revisionId);assert.ok(reopened.snapshot.results.every(r=>r.freshness==='Reassessment needed'));
  assert.equal(Number((await database().query('SELECT count(*) FROM structor.elements WHERE revision_id=$1',[restored.revisionId])).rows[0].count),model.elements.length);
  const locked=await createProposal(owner,project.id,reopened.current_revision,d.id,[{kind:'lock',ids:[room.id],locked:true}]);await acceptProposal(owner,project.id,locked.id);
  const latest=await ownedProject(owner,project.id);
  await assert.rejects(()=>createProposal(owner,project.id,latest.current_revision,d.id,[{kind:'rename_room',id:room.id,name:'Blocked'}]),/protected/);
  const editable=latest.snapshot.elements.find(e=>e.type==='room'&&e.id!==room.id&&e.floorId===room.floorId)!;
  const request={baseRevision:latest.current_revision,designId:d.id,floorId:editable.floorId,selectedIds:[],text:'Rename this room to Demo room'};
  const interpreter:ProjectInterpreter=async ctx=>validateProjectIntent({status:'ready',targetIds:[editable.id],goals:['Rename this room to Demo room'],preservedConditions:[],permittedChanges:['rename_room'],missingDecisions:[],commands:[{action:'rename_room',targetId:editable.id,hostId:null,field:null,number:null,text:'Demo room',offset:null,width:null,openingType:null,evidence:'Rename this room to Demo room'}]},ctx);
  const clarification=await startInstruction(owner,project.id,request,async()=>{throw new Error('An ambiguous selection must not call the interpreter.');});
  const question=await completedJob(clarification.jobId);assert.equal(question.result.status,'needs_information');assert.match(question.result.question,/Which room/);
  const answered=await answerInstruction(owner,project.id,clarification.jobId,{text:'Use my selected room.',selectedIds:[editable.id]},interpreter);
  const ready=await completedJob(answered.jobId);assert.equal(ready.result.status,'ready');assert.equal(ready.result.proposal.baseRevision,latest.current_revision);
  assert.equal((await ownedProject(owner,project.id)).current_revision,latest.current_revision,'Preparing a proposal must not change accepted geometry.');
  await acceptProposal(owner,project.id,ready.result.proposal.id);
  const afterAnswer=await ownedProject(owner,project.id);assert.notEqual(afterAnswer.current_revision,latest.current_revision);
  const countBefore=Number((await database().query('SELECT count(*) FROM structor.proposals WHERE project_id=$1',[project.id])).rows[0].count);
  let release!:()=>void,entered!:()=>void;const enteredPromise=new Promise<void>(resolve=>{entered=resolve;}),late=new Promise<void>(resolve=>{release=resolve;});
  const delayed:ProjectInterpreter=async(ctx)=>{entered();await late;return interpreter(ctx);};
  const pending=await startInstruction(owner,project.id,{...request,baseRevision:afterAnswer.current_revision,selectedIds:[editable.id]},delayed);
  await enteredPromise;assert.equal((await cancelInstruction(owner,project.id,pending.jobId)).cancelled,true);release();
  const cancelled=await completedJob(pending.jobId);assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.result.proposal,undefined);
  assert.equal(Number((await database().query('SELECT count(*) FROM structor.proposals WHERE project_id=$1',[project.id])).rows[0].count),countBefore);
  assert.equal((await ownedProject(owner,project.id)).current_revision,afterAnswer.current_revision);
  const failed=await startInstruction(owner,project.id,{...request,baseRevision:afterAnswer.current_revision,selectedIds:[editable.id]},async()=>{throw new AgentError('AUTH','Groq rejected the API key. Verify GROQ_API_KEY.',503);});
  const failure=await completedJob(failed.jobId);assert.equal(failure.status,'failed');assert.doesNotMatch(failure.result.message,/Groq|API|key/i);
  await assert.rejects(()=>answerInstruction(owner,project.id,failed.jobId,{text:'An answer',selectedIds:[editable.id]}),{status:409});
  await assert.rejects(()=>retryInstruction(owner,project.id,clarification.jobId),{status:409});
  console.info('Clarification, accepted instructions, late cancellation and safe failure checks passed.');
  const fileBytes=Buffer.from('Synthetic attachment fixture. Not a customer drawing.');
  const upload=Object.assign(Readable.from([fileBytes]),{headers:{'x-file-name':'workflow-fixture.txt','content-type':'text/plain'}}) as unknown as IncomingMessage;
  const asset=await uploadAsset(upload,project.id);assetId=asset.id;
  assert.deepEqual((await downloadAsset(project.id,asset.id)).bytes,fileBytes);
  await assert.rejects(()=>downloadAsset(crypto.randomUUID(),asset.id),{status:404});
  await writeFile(join('data/assets',asset.id),'Fixture bytes changed for integrity test.');
  await assert.rejects(()=>downloadAsset(project.id,asset.id),{status:503});
  const beforeFailure=await ownedProject(owner,project.id);
  await assert.rejects(()=>transaction(async client=>{await client.query('UPDATE structor.projects SET name=$1 WHERE id=$2',['Should roll back',project.id]);await client.query('SELECT 1/0');}));
  const afterFailure=await ownedProject(owner,project.id);assert.equal(afterFailure.name,beforeFailure.name);assert.equal(afterFailure.current_revision,beforeFailure.current_revision);
  const invalid=structuredClone(afterFailure.snapshot),invalidName=`Invalid import fixture ${crypto.randomUUID()}`;invalid.brief.name=invalidName;invalid.briefValues.name.value=invalidName;invalid.brief.width=8;invalid.briefValues.width.value=8;
  await assert.rejects(()=>createProject(owner,invalid));
  assert.equal(Number((await database().query('SELECT count(*) FROM structor.projects WHERE name=$1',[invalidName])).rows[0].count),0);
  console.info('Attachment ownership/integrity and failed-write/import recovery checks passed.');
 }finally{
  if(assetId)await unlink(join('data/assets',assetId)).catch(()=>{});
  if(projectId){await database().query('DELETE FROM structor.relationships WHERE revision_id IN (SELECT id FROM structor.revisions WHERE project_id=$1)',[projectId]);await database().query('DELETE FROM structor.elements WHERE revision_id IN (SELECT id FROM structor.revisions WHERE project_id=$1)',[projectId]);await database().query('DELETE FROM structor.records WHERE revision_id IN (SELECT id FROM structor.revisions WHERE project_id=$1)',[projectId]);for(const table of ['assets','messages','jobs','proposals','audit'])await database().query(`DELETE FROM structor.${table} WHERE project_id=$1`,[projectId]);await database().query('UPDATE structor.projects SET current_revision=NULL WHERE id=$1',[projectId]);await database().query('UPDATE structor.revisions SET parent_id=NULL WHERE project_id=$1',[projectId]);await database().query('DELETE FROM structor.revisions WHERE project_id=$1',[projectId]);await database().query('DELETE FROM structor.projects WHERE id=$1',[projectId]);}
  await closeDatabase();
 }
});

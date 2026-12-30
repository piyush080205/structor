import { detachImportedEvidence } from '../src/professional.ts';
import { planningAssessment } from '../src/siliguriRules.ts';
import type { PoolClient } from 'pg';
import { isDeepStrictEqual } from 'node:util';
import { database, transaction } from './database.ts';
import { validateModel, type BuildingModelV2, quantities, floorDrawing } from '../src/buildingModel.ts';
import { deriveIntelligence } from '../src/intelligence.ts';
import { indicativeResults } from '../src/disciplineModules.ts';
import { applyOperations } from './changes.ts';
export class HttpError extends Error {status:number;constructor(status:number,message:string){super(message);this.status=status;}}
export async function ownedProject(owner:string,id:string,client:Pick<PoolClient,'query'>=database(),lock=false){
 if(lock){
  // Lock the project first, then read its revision in a fresh statement snapshot.
  // A joined FOR UPDATE can lose its row after waiting for a concurrent acceptance.
  const locked=await client.query('SELECT * FROM structor.projects WHERE id=$1 AND owner_id=$2 FOR UPDATE',[id,owner]);
  if(!locked.rowCount)throw new HttpError(404,'Project not found.');
  const row=locked.rows[0],revision=await client.query('SELECT snapshot FROM structor.revisions WHERE id=$1 AND project_id=$2',[row.current_revision,id]);
  if(!revision.rowCount)throw new HttpError(409,'The current revision is unavailable. Reload the project.');
  return {...row,snapshot:revision.rows[0].snapshot} as {id:string;name:string;current_revision:string;snapshot:BuildingModelV2};
 }
 const result=await client.query('SELECT p.*,r.snapshot FROM structor.projects p JOIN structor.revisions r ON r.id=p.current_revision WHERE p.id=$1 AND p.owner_id=$2',[id,owner]);
 if(!result.rowCount)throw new HttpError(404,'Project not found.');return result.rows[0] as {id:string;name:string;current_revision:string;snapshot:BuildingModelV2};
}
async function verifyProfessionalAssets(client:Pick<PoolClient,'query'>,projectId:string,model:BuildingModelV2){
 const ids=[...new Set([...(model.professional?.documents.flatMap(d=>d.assetId?[d.assetId]:[])??[]),...(model.submission?.controls.flatMap(c=>[c.surveyAssetId,c.controlAssetId].filter((s):s is string=>!!s))??[]),...(model.submission?.reviews.flatMap(r=>r.assetId?[r.assetId]:[])??[])])];if(!ids.length)return;
 const result=await client.query('SELECT id FROM structor.assets WHERE project_id=$1 AND id=ANY($2::uuid[])',[projectId,ids]);
 if(result.rowCount!==ids.length)throw new HttpError(400,'Document references must point to files attached to this project. Attach the evidence file before linking it.');
}
async function insertRevision(client:PoolClient,owner:string,projectId:string,parent:string|null,designId:string|null,model:BuildingModelV2,summary:string){
 const revisionId=crypto.randomUUID();validateModel(model);await verifyProfessionalAssets(client,projectId,model);
 for(const d of model.designs)if(!model.results.some(r=>r.designId===d.id))model.results.push(...indicativeResults(model,d.id,revisionId));
 await client.query('INSERT INTO structor.revisions(id,project_id,parent_id,design_id,author,summary,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7)',[revisionId,projectId,parent,designId,owner,summary,model]);
 await client.query(`INSERT INTO structor.elements(revision_id,id,design_id,floor_id,type,record) SELECT $1,(e->>'id')::uuid,(e->>'designId')::uuid,(e->>'floorId')::uuid,e->>'type',e FROM jsonb_array_elements($2::jsonb) e`,[revisionId,JSON.stringify(model.elements)]);
 const relationships=model.elements.flatMap(e=>{const targets=e.type==='wall'?e.roomIds:(e.type==='door'||e.type==='window')?[e.wallId]:[];return targets.map(target=>({elementId:e.id,targetId:target,kind:e.type==='wall'?'boundary':'host'}));});
 await client.query(`INSERT INTO structor.relationships(revision_id,element_id,target_id,kind) SELECT $1,(e->>'elementId')::uuid,(e->>'targetId')::uuid,e->>'kind' FROM jsonb_array_elements($2::jsonb) e`,[revisionId,JSON.stringify(relationships)]);
 const records:( {kind:string;id:string;record:unknown})[]=[];
 for(const kind of ['requirements','constraints','results','issues','sources'] as const)for(const record of model[kind])records.push({kind,id:record.id,record});
 if(model.professional)for(const d of model.designs)records.push({kind:'professional',id:d.id,record:{planningFacts:model.professional.planningFacts?.find(f=>f.designId===d.id)??null,manualItems:model.professional.manualItems?.filter(r=>r.input.designId===d.id)??[],takeoff:model.professional.takeoffs.find(t=>t.designId===d.id)??null,beams:model.professional.beams.filter(b=>b.designId===d.id),documents:model.professional.documents.filter(p=>p.designId===d.id)}});
 for(const d of model.designs){if(model.engineering)records.push({kind:'engineering',id:d.id,record:{structure:model.engineering.structures.find(s=>s.input.designId===d.id)??null,services:model.engineering.services.find(s=>s.input.designId===d.id)??null}});if(model.submission)records.push({kind:'submission',id:d.id,record:{controls:model.submission.controls.find(s=>s.designId===d.id)??null,reviews:model.submission.reviews.filter(s=>s.designId===d.id),evidence:model.submission.evidence?.filter(s=>s.designId===d.id)??[]}});}
 for(const interior of model.interiors??[])records.push({kind:'interior',id:interior.designId,record:interior});
 for(const appearance of model.appearances??[])records.push({kind:'appearance',id:appearance.designId,record:appearance});
 for(const layout of model.mepLayouts??[])records.push({kind:'mep',id:layout.designId,record:layout});
 for(const d of model.designs)records.push({kind:'quantities',id:d.id,record:quantities(model,d.id)});
 for(const d of model.designs)records.push({kind:'planning',id:d.id,record:planningAssessment(model,d.id)});
 await client.query(`INSERT INTO structor.records(revision_id,kind,id,record) SELECT $1,e->>'kind',e->>'id',e->'record' FROM jsonb_array_elements($2::jsonb) e`,[revisionId,JSON.stringify(records)]);
 await client.query('UPDATE structor.projects SET current_revision=$1,name=$2,updated_at=now() WHERE id=$3',[revisionId,model.brief.name,projectId]);
 await client.query('INSERT INTO structor.audit(id,project_id,owner_id,action,detail) VALUES($1,$2,$3,$4,$5)',[crypto.randomUUID(),projectId,owner,'revision',{revisionId,parent,summary}]);return revisionId;
}
export async function createProject(owner:string,model:BuildingModelV2){model=detachImportedEvidence(model);return transaction(async client=>{
 const id=crypto.randomUUID();await client.query('INSERT INTO structor.projects(id,owner_id,name) VALUES($1,$2,$3)',[id,owner,model.brief.name]);
 const revisionId=await insertRevision(client,owner,id,null,null,model,'Project created or imported');return {id,revisionId,model};
});}
export async function createProposal(owner:string,projectId:string,baseRevision:string,designId:string,operations:unknown,client:Pick<PoolClient,'query'>=database()){
 const project=await ownedProject(owner,projectId,client);if(project.current_revision!==baseRevision)throw new HttpError(409,'The project has changed. Reload it before requesting another change.');
 const {model,effects}=applyOperations(project.snapshot,designId,operations,baseRevision),id=crypto.randomUUID();await verifyProfessionalAssets(client,projectId,model);
 await client.query("INSERT INTO structor.proposals(id,project_id,base_revision,design_id,status,intent,snapshot,effects) VALUES($1,$2,$3,$4,'ready',$5,$6,$7)",[id,projectId,baseRevision,designId,JSON.stringify(operations),model,effects]);return {id,baseRevision,designId,status:'ready',model,effects};
}
export async function projectRevision(owner:string,projectId:string,revisionId:string){
 await ownedProject(owner,projectId);
 const row=(await database().query('SELECT id,project_id,parent_id,design_id,summary,created_at,snapshot FROM structor.revisions WHERE project_id=$1 AND id=$2',[projectId,revisionId])).rows[0];
 if(!row)throw new HttpError(404,'Revision not found.');return row as {id:string;project_id:string;parent_id:string|null;design_id:string|null;summary:string;created_at:string;snapshot:BuildingModelV2};
}
export async function acceptProposal(owner:string,projectId:string,id:string){return transaction(async client=>{
 const project=await ownedProject(owner,projectId,client,true),proposal=(await client.query('SELECT * FROM structor.proposals WHERE id=$1 AND project_id=$2 FOR UPDATE',[id,projectId])).rows[0];
 if(!proposal)throw new HttpError(404,'Change proposal not found.');
 if(proposal.status==='accepted')return {revisionId:proposal.accepted_revision,duplicate:true};
 if(proposal.status!=='ready')throw new HttpError(409,'This proposal has already been rejected.');
 if(project.current_revision!==proposal.base_revision)throw new HttpError(409,'The project has changed. Request a new proposal; this one cannot overwrite it.');
 const {model}=applyOperations(project.snapshot,proposal.design_id,proposal.intent,proposal.base_revision);
 const preview=validateModel(proposal.snapshot);
 if(!isDeepStrictEqual(model,preview))throw new HttpError(409,'The proposed change no longer matches its validated preview.');
 const revisionId=await insertRevision(client,owner,projectId,project.current_revision,proposal.design_id,preview,'Accepted project change');
 await client.query("UPDATE structor.proposals SET status='accepted',accepted_revision=$1 WHERE id=$2",[revisionId,id]);return {revisionId,duplicate:false};
});}
export async function restoreRevision(owner:string,projectId:string,baseRevision:string,target:string){return transaction(async client=>{
 const project=await ownedProject(owner,projectId,client,true);if(project.current_revision!==baseRevision)throw new HttpError(409,'Reload the project before restoring a revision.');
 const row=(await client.query('SELECT snapshot FROM structor.revisions WHERE project_id=$1 AND id=$2',[projectId,target])).rows[0];if(!row)throw new HttpError(404,'Revision not found.');
 const model=validateModel(row.snapshot);
 const protectedIds=new Set(project.snapshot.constraints.flatMap(c=>c.elementIds));
 for(const e of project.snapshot.elements)if((e.locked||protectedIds.has(e.id))&&!isDeepStrictEqual(e,model.elements.find(r=>r.id===e.id)))throw new HttpError(409,'Unlock protected elements before restoring a revision that changes them.');
 for(const r of model.results)r.freshness='Reassessment needed';
 return {revisionId:await insertRevision(client,owner,projectId,project.current_revision,null,model,`Restored revision ${target}`)};
});}
export async function calculateResults(owner:string,projectId:string,baseRevision:string,designId:string){
 const project=await ownedProject(owner,projectId);if(project.current_revision!==baseRevision)throw new HttpError(409,'Reload the project first.');
 const d=project.snapshot.designs.find(d=>d.id===designId);if(!d)throw new HttpError(404,'Design not found.');
 return d.floors.map(f=>deriveIntelligence(floorDrawing(project.snapshot,d.id,f.id),{...project.snapshot.brief,floors:1}));
}

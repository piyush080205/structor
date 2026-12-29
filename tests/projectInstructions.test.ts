import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { importLegacy } from '../src/buildingModel.ts';
import { indicativeResults } from '../src/disciplineModules.ts';
import { assembleInstructionContext, clarificationForSelection } from '../server/instructionContext.ts';
import { validateProjectIntent, createProjectInterpreter, type ProjectIntent } from '../server/projectIntent.ts';
import { applyOperations } from '../server/changes.ts';
function fixture(){
 const model=importLegacy({version:1,brief:{...defaults},proposals:[generate(defaults)[0]],selected:0}),design=model.designs[0],floor=design.floors[0];
 const room=model.elements.find(e=>e.type==='room'&&e.floorId===floor.id)!;
 return {model,design,floor,room,baseRevision:crypto.randomUUID()};
}
const command=(values:Partial<ProjectIntent['commands'][number]>):ProjectIntent['commands'][number]=>({action:'rename_room',targetId:null,hostId:null,field:null,number:null,text:null,offset:null,width:null,openingType:null,evidence:'',...values});
function ready(cmd:ProjectIntent['commands'][number],extra:Partial<ProjectIntent>={}):ProjectIntent{return {status:'ready',targetIds:[cmd.targetId,cmd.hostId].filter((id):id is string=>!!id),goals:[cmd.evidence],preservedConditions:[],permittedChanges:[cmd.action],missingDecisions:[],commands:[cmd],...extra};}
test('context includes selected geometry, adjacent rooms, hosted openings, locks and revision dependencies',()=>{
 const f=fixture(),wall=f.model.elements.find(e=>e.type==='wall'&&e.floorId===f.floor.id&&e.legacyId?.endsWith('hall-l'))!;
 f.room.locked=true;f.model.results=indicativeResults(f.model,f.design.id,f.baseRevision);
 f.model.constraints.push({id:crypto.randomUUID(),text:'Preserve room',elementIds:[f.room.id]});
 const ctx=assembleInstructionContext(f.model,{baseRevision:f.baseRevision,designId:f.design.id,floorId:f.floor.id,selectedIds:[f.room.id],text:'Rename this room to Family room'});
 assert.equal(ctx.baseRevision,f.baseRevision);assert.ok(ctx.adjacent.some(e=>e.id===wall.id));assert.ok(ctx.locks.includes(f.room.id));assert.equal(ctx.constraints.length,1);assert.equal(ctx.dependencies.length,3);assert.ok(ctx.candidates.every(e=>e.floorId===f.floor.id));
});
test('deictic target resolution uses selected type and refuses missing or ambiguous selections',()=>{
 const f=fixture(),input={baseRevision:f.baseRevision,designId:f.design.id,floorId:f.floor.id,selectedIds:[],text:'Rename this room to Family room'};
 assert.match(clarificationForSelection(assembleInstructionContext(f.model,input))!,/Which room/);
 const door=f.model.elements.find(e=>e.type==='door'&&e.floorId===f.floor.id)!;
 assert.equal(clarificationForSelection(assembleInstructionContext(f.model,{...input,selectedIds:[door.id,f.room.id]})),null);
 assert.match(clarificationForSelection(assembleInstructionContext(f.model,{...input,text:'Move this door',selectedIds:[f.room.id]}))!,/Which door/);
});
test('selected room rename is grounded in user evidence and cannot use contextual values',()=>{
 const f=fixture(),text='Rename this room to Family room',ctx=assembleInstructionContext(f.model,{...f,designId:f.design.id,floorId:f.floor.id,selectedIds:[f.room.id],text});
 const c=command({targetId:f.room.id,text:'Family room',evidence:text});
 assert.deepEqual(validateProjectIntent(ready(c),ctx).operations,[{kind:'rename_room',id:f.room.id,name:'Family room'}]);
 assert.throws(()=>validateProjectIntent(ready({...c,text:'Invented name'}),ctx),/text is missing/);
 assert.throws(()=>validateProjectIntent(ready({...c,action:'set_brief',targetId:null,field:'budget',number:6500000,text:null}),ctx),/brief field/);
});
test('same room names on different floors require a selected floor or selection',()=>{
 const f=fixture(),name=f.room.type==='room'?f.room.name:'',text=`Rename ${name} to Family room`,input={baseRevision:f.baseRevision,designId:f.design.id,selectedIds:[],text};
 const c=command({targetId:f.room.id,text:'Family room',evidence:text});
 assert.throws(()=>validateProjectIntent(ready(c),assembleInstructionContext(f.model,input)),/ambiguous/);
 assert.equal(validateProjectIntent(ready(c),assembleInstructionContext(f.model,{...input,floorId:f.floor.id})).operations.length,1);
});
test('free-text resize uses coordinated shared partitions instead of independent room overlap checks',()=>{
 const f=fixture();if(f.room.type!=='room')throw Error();
 const size=f.room.w+.2,text=`Set this room width to ${size} m`,ctx=assembleInstructionContext(f.model,{baseRevision:f.baseRevision,designId:f.design.id,floorId:f.floor.id,selectedIds:[f.room.id],text});
 const {operations}=validateProjectIntent(ready(command({action:'resize_room',targetId:f.room.id,field:'width',number:size,evidence:text})),ctx);
 const next=applyOperations(f.model,f.design.id,operations,f.baseRevision);assert.ok(next.effects.modified.length>1);assert.equal(next.model.elements.find(e=>e.id===f.room.id)?.type,'room');
});
test('preserved fields are enforced during preview and again during acceptance',()=>{
 const f=fixture();if(f.room.type!=='room')throw Error();
 const size=f.room.w+.2,text=`Set this room width to ${size} m and keep its width unchanged`,ctx=assembleInstructionContext(f.model,{baseRevision:f.baseRevision,designId:f.design.id,floorId:f.floor.id,selectedIds:[f.room.id],text});
 const c=command({action:'resize_room',targetId:f.room.id,field:'width',number:size,evidence:text});
 const {operations}=validateProjectIntent(ready(c,{preservedConditions:[{targetId:f.room.id,fields:['width'],evidence:'keep its width unchanged'}]}),ctx);
 assert.throws(()=>applyOperations(f.model,f.design.id,operations,f.baseRevision),/preserved width/);
});
test('opening relocation preserves existing width and uses the actual host',()=>{
 const f=fixture(),door=f.model.elements.find(e=>e.type==='door'&&e.floorId===f.floor.id)!;if(door.type!=='door')throw Error();
 const text='Move this door to offset 1 m',ctx=assembleInstructionContext(f.model,{baseRevision:f.baseRevision,designId:f.design.id,floorId:f.floor.id,selectedIds:[door.id],text});
 const c=command({action:'opening',targetId:door.id,hostId:door.wallId,openingType:'door',offset:1,evidence:text});
 assert.deepEqual(validateProjectIntent(ready(c),ctx).operations,[{kind:'opening',id:door.id,wallId:door.wallId,type:'door',offset:1,width:door.width}]);
 assert.throws(()=>validateProjectIntent(ready({...c,offset:7}),ctx),/not stated/);
 assert.throws(()=>validateProjectIntent(ready({...c,openingType:'window'}),ctx),/door or window/);
});
test('locked hosts prevent adding or relocating openings through the manual proposal path',()=>{
 const f=fixture(),wall=f.model.elements.find(e=>e.type==='wall'&&e.floorId===f.floor.id&&e.legacyId?.endsWith('east'))!;wall.locked=true;
 assert.throws(()=>applyOperations(f.model,f.design.id,[{kind:'opening',wallId:wall.id,type:'window',offset:1,width:1}]),/protected wall/);
});
test('area requests fit through controlled shared edges and remain confined to the requested floor',()=>{
 const f=fixture();if(f.room.type!=='room')throw Error();const area=(f.room.w+.1)*f.room.h;
 const next=applyOperations(f.model,f.design.id,[{kind:'set_room_area',id:f.room.id,area}]);const room=next.model.elements.find(e=>e.id===f.room.id)!;
 assert.ok(room.type==='room'&&Math.abs(room.w*room.h-area)<1e-6);assert.deepEqual(next.model.elements.filter(e=>e.floorId!==f.floor.id),f.model.elements.filter(e=>e.floorId!==f.floor.id));
});
test('provider request carries bounded revision context and validates the returned intent',async()=>{
 const f=fixture(),text='Rename this room to Family room',ctx=assembleInstructionContext(f.model,{baseRevision:f.baseRevision,designId:f.design.id,floorId:f.floor.id,selectedIds:[f.room.id],text}),intent=ready(command({targetId:f.room.id,text:'Family room',evidence:text}));
 const interpret=createProjectInterpreter({key:'test-key',model:'test-model',fetcher:async(_url,init)=>{const body=JSON.parse(String(init?.body));const sent=JSON.parse(body.messages[1].content);assert.equal(sent.baseRevision,f.baseRevision);assert.ok(sent.adjacent.length);assert.ok(Array.isArray(sent.locks));return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(intent)}}]}));}});
 assert.equal((await interpret(ctx)).operations[0].kind,'rename_room');
});
test('floor-scoped requirements do not apply to unrelated alternatives',()=>{
 const model=importLegacy({version:1,brief:defaults,proposals:generate(defaults).slice(0,2),selected:0}),d=model.designs[0],r=model.elements.find(e=>e.type==='room'&&e.designId===d.id)!;
 if(r.type!=='room')throw Error();
 const result=applyOperations(model,d.id,[{kind:'requirement',name:r.name,minArea:r.w*r.h,floorId:r.floorId}]);assert.equal(result.model.requirements.length,1);
});
test('previous numeric values cannot be substituted for requested destinations',()=>{
 const f=fixture(),text='Set this room width from 4 to 5 m',ctx=assembleInstructionContext(f.model,{baseRevision:f.baseRevision,designId:f.design.id,floorId:f.floor.id,selectedIds:[f.room.id],text});
 assert.throws(()=>validateProjectIntent(ready(command({action:'resize_room',targetId:f.room.id,field:'width',number:4,evidence:text})),ctx),/destination/);
});
test('unresolved or unsupported model results cannot contain hidden edits',()=>{
 const f=fixture(),ctx=assembleInstructionContext(f.model,{baseRevision:f.baseRevision,designId:f.design.id,selectedIds:[],text:'Design the structure'});
 const bad=ready(command({targetId:f.room.id,text:'Family room',evidence:ctx.text}),{status:'unsupported'});
 assert.throws(()=>validateProjectIntent(bad,ctx),/unresolved/);
 assert.throws(()=>assembleInstructionContext(f.model,{baseRevision:f.baseRevision,designId:f.design.id,selectedIds:[crypto.randomUUID()],text:'Rename this room'}),/outside this design/);
});

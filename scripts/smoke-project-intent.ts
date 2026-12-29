import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { importLegacy } from '../src/buildingModel.ts';
import { assembleInstructionContext } from '../server/instructionContext.ts';
import { createProjectInterpreter } from '../server/projectIntent.ts';
import { applyOperations } from '../server/changes.ts';
// Synthetic geometry only; no saved customer project or database writes.
const model=importLegacy({version:1,brief:defaults,proposals:[generate(defaults)[0]],selected:0}),design=model.designs[0],room=model.elements.find(e=>e.type==='room')!;
const context=assembleInstructionContext(model,{baseRevision:crypto.randomUUID(),designId:design.id,floorId:room.floorId,selectedIds:[room.id],text:'Rename this room to Family room'});
try{
 const interpret=createProjectInterpreter({key:process.env.GROQ_API_KEY,model:process.env.GROQ_MODEL||'openai/gpt-oss-120b'});
 const result=await interpret(context);
 if(result.intent.status!=='ready'||result.operations.length!==1||result.operations[0].kind!=='rename_room'||result.operations[0].id!==room.id||result.operations[0].name!=='Family room')throw new Error('The live interpreter did not return the requested edit.');
 applyOperations(model,design.id,result.operations,context.baseRevision);
 console.log('Live project intent passed schema, selection, evidence and controlled-operation validation. No project was saved or changed.');
}catch(error){const code=(error as {code?:string}).code??'INVALID_INTENT';console.error(`Live project intent failed (${code}). No project was saved or changed.`);process.exitCode=1;}

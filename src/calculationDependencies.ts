import type { BuildingModelV2, Element } from './buildingModel.ts';
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function group(e:Element){return e.type==='room'?'rooms':e.type==='wall'?'walls':e.type==='door'||e.type==='window'?'openings':'concepts';}
export function changedCalculationInputs(before:BuildingModelV2,after:BuildingModelV2){
 const changed=new Set<string>(),oldById=new Map(before.elements.map(e=>[e.id,e])),newById=new Map(after.elements.map(e=>[e.id,e]));
 for(const id of new Set([...oldById.keys(),...newById.keys()])){
  const old=oldById.get(id),next=newById.get(id);
  if(!old||!next||old.type!==next.type||old.floorId!==next.floorId||old.designId!==next.designId){
   for(const e of [old,next])if(e){changed.add(`design.${e.designId}.${group(e)}`);changed.add(`floor.${e.floorId}.${group(e)}`);}
  }
  if(!old||!next){changed.add(`${id}.*`);continue;}
  const a=old as unknown as Record<string,unknown>,b=next as unknown as Record<string,unknown>;
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
   if(['locked','legacyId','boundary','roomIds'].includes(key)||equal(a[key],b[key]))continue;
   changed.add(`${id}.${key}`);
   if(['x','y','w','h','length','vertical','offset','width','wallId','type','geometry','floorId'].includes(key))changed.add(`${id}.geometry`);
   if(['wallId','offset','width','type'].includes(key))changed.add(`${id}.host`);
  }
 }
 for(const key of new Set([...Object.keys(before.brief),...Object.keys(after.brief)])){
  if(!equal(before.brief[key as keyof typeof before.brief],after.brief[key as keyof typeof after.brief]))changed.add(`brief.${key}`);
 }
 for(const key of new Set([...Object.keys(before.briefValues),...Object.keys(after.briefValues)]))if(!equal(before.briefValues[key]?.value,after.briefValues[key]?.value))changed.add(`brief.${key}`);
 for(const d of before.designs){const next=after.designs.find(n=>n.id===d.id);if(!next||!equal(d.floors,next.floors))changed.add(`design.${d.id}.floors`);}
 return changed;
}
export function consumesChangedInputs(consumes:string[],changed:Set<string>){
 return consumes.some(dependency=>[...changed].some(field=>dependency===field||(dependency.endsWith('.*')&&field.startsWith(dependency.slice(0,-1)))||(field.endsWith('.*')&&dependency.startsWith(field.slice(0,-1)))));
}

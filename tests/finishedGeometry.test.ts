import {stairFor} from '../src/stairs.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roofCells,finishedGeometry} from '../src/finishedGeometry.ts';
import {defaultAppearance,appearanceSettingsSchema} from '../src/appearanceSchema.ts';
import {generate} from '../src/engine.ts';
import {defaults,buildingTypes,type Room} from '../src/model.ts';
import {importLegacy,floorDrawing,validateModel,quantities} from '../src/buildingModel.ts';
import {applyOperations} from '../server/changes.ts';
import {generateMep,currentMep} from '../src/mep.ts';
import {windowConnections} from '../src/windows.ts';
const room=(x:number,y:number,w:number,h:number):Room=>({id:`${x},${y}`,name:'Fixture',kind:'living',x,y,w,h});
const area=(cells:ReturnType<typeof roofCells>)=>cells.reduce((a,c)=>a+c.w*c.h,0);
test('roof union preserves an open courtyard, overlapping rectangles and stepped upper floors',()=>{
 const ring=[room(0,0,8,2),room(0,6,8,2),room(0,2,2,4),room(6,2,2,4)];
 assert.equal(area(roofCells(ring,[],6.4)),48);assert.ok(!roofCells(ring,[],6.4).some(c=>c.x<4&&c.x+c.w>4&&c.y<4&&c.y+c.h>4));
 assert.equal(area(roofCells([room(0,0,4,4),room(2,0,4,4)],[],3.2)),24);
 assert.equal(area(roofCells([room(0,0,10,10)],[room(2,2,6,6)],3.2)),64);
 assert.equal(area(roofCells([room(0,0,10,10)],[room(0,0,10,10)],3.2)),0);
});
for(const use of buildingTypes)test(`finished geometry preserves ${use} models across one to three floors`,()=>{
 for(const floors of [1,2,3])for(const p of generate({...defaults,use,floors})){
  const brief={...defaults,use,floors},m=importLegacy({version:1,brief,proposals:[p],selected:0}),before=JSON.stringify(m),d=m.designs[0],drawings=d.floors.map(f=>floorDrawing(m,d.id,f.id)),g=finishedGeometry(drawings,brief);
  assert.equal(JSON.stringify(m),before);assert.ok(g.boxes.every(b=>[b.x,b.y,b.z,b.w,b.h,b.d].every(Number.isFinite)&&b.w>0&&b.h>0&&b.d>0));
  assert.ok(Math.abs(area(g.roofs)-drawings.at(-1)!.rooms.reduce((a,r)=>a+r.w*r.h,0))<1e-5);
  for(const [index,drawing] of drawings.entries()){
   const stair=index>0?stairFor(drawing):null;if(stair)for(const slab of g.boxes.filter(b=>b.role==='floor'&&b.sourceId===stair.roomId&&Math.abs(b.y-index*3.2)<1e-6)){const h=stair.blocked;assert.ok(slab.x+slab.w<=h.x+1e-6||slab.x>=h.x+h.w-1e-6||slab.z+slab.d<=h.y+1e-6||slab.z>=h.y+h.h-1e-6,'Upper floor must retain stair opening');}
   const expected=windowConnections(drawing).filter(c=>c.exposed).map(c=>c.window.id).sort();assert.deepEqual(g.openings.filter(o=>o.floor===index&&o.kind==='window').map(o=>o.id).sort(),expected);
   for(const opening of drawing.openings){const panel=g.boxes.find(b=>b.sourceId===opening.id&&b.role===opening.kind)!;assert.ok(panel);assert.ok(Math.abs(panel.y-(index*3.2+.12+(opening.kind==='window'?.9:0)))<1e-6);}
  }
  for(const t of g.trees)assert.ok(drawings.flatMap(p=>p.rooms).every(r=>t.x+t.radius<=r.x||t.x-t.radius>=r.x+r.w||t.y+t.radius<=r.y||t.y-t.radius>=r.y+r.h));
 }
});
test('appearance changes persist independently and preserve geometry, quantities and current MEP',()=>{
 const base=importLegacy({version:1,brief:defaults,proposals:[generate(defaults)[0]],selected:0}),d=base.designs[0];base.mepLayouts=[generateMep(base,d.id)];const copy=structuredClone(base);
 const result=applyOperations(base,d.id,[{kind:'set_appearance',settings:{...defaultAppearance,palette:'brick-timber',lighting:'evening'}}]);
 assert.deepEqual(base,copy);assert.deepEqual(result.model.elements,base.elements);assert.deepEqual(result.model.mepLayouts,base.mepLayouts);assert.ok(currentMep(result.model,d.id));assert.deepEqual(quantities(result.model,d.id),quantities(base,d.id));assert.deepEqual(result.effects.affectedSystems,[]);assert.equal(result.effects.records.length,4);
 assert.equal(validateModel(JSON.parse(JSON.stringify(result.model))).appearances![0].settings.palette,'brick-timber');
 assert.throws(()=>validateModel({...base,appearances:[{designId:crypto.randomUUID(),settings:defaultAppearance}]}));
 assert.throws(()=>validateModel({...result.model,appearances:[...result.model.appearances!,...result.model.appearances!]}));
 assert.equal(appearanceSettingsSchema.safeParse({...defaultAppearance,parapetHeight:8}).success,false);
 assert.equal(validateModel(base).appearances,undefined);
});

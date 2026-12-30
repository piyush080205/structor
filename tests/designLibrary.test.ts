import { typedCandidates } from '../src/typedLayouts.ts';
import { generatedFloorDrawings } from '../src/floorOpenings.ts';
import { buildingAccess } from '../src/access.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildingTypes, defaults, projectSchema, type Project } from '../src/model.ts';
import { generate, geometryIssues, calculate } from '../src/engine.ts';
import { availableDesigns, designLibrary, generateLibraryDesigns, libraryCandidates } from '../src/designLibrary.ts';
import { deriveIntelligence } from '../src/intelligence.ts';
import { addLibraryProposals, parseProject } from '../src/projectEdits.ts';

test('new projects offer only circulation-routable alternatives, not every catalog candidate',()=>{
 for(const use of buildingTypes){const proposals=generate({...defaults,use}),count=use==='House'?6:use==='Restaurant'?2:3;assert.equal(proposals.length,count);assert.equal(new Set(proposals.map(p=>p.id)).size,count);for(const p of proposals){const access=buildingAccess(generatedFloorDrawings(p,2));assert.equal(access.connected,access.roomCount);assert.equal(access.interRoomDoorCount,0);assert.deepEqual(access.issues,[]);}}
});

test('library families change room organization rather than just uniformly scaling the same plan',()=>{
 const layouts=libraryCandidates(defaults);
 const signatures=layouts.map(p=>{const xmin=Math.min(...p.rooms.map(r=>r.x)),ymin=Math.min(...p.rooms.map(r=>r.y)),w=Math.max(...p.rooms.map(r=>r.x+r.w))-xmin,h=Math.max(...p.rooms.map(r=>r.y+r.h))-ymin;return p.rooms.map(r=>[r.kind,(r.x-xmin)/w,(r.y-ymin)/h,r.w/w,r.h/h].map(n=>typeof n==='number'?n.toFixed(3):n).join(',')).sort().join(';');});
 assert.equal(new Set(signatures).size,layouts.length);
});

test('courtyard and L-wing layouts reserve genuinely open area outside room quantities',()=>{
 for(const id of ['courtyard','l-wing']){const p=libraryCandidates(defaults).find(p=>p.id===id)!;const d=deriveIntelligence(p,defaults),f=d.structure.footprint!;assert.ok(d.metrics.area<f.w*f.h*.85);assert.equal(calculate(p,defaults).total,Math.round(p.rooms.reduce((sum,r)=>sum+r.w*r.h,0)*defaults.floors*100)/100);}
});

test('new templates generate valid walls, openings and recognized door connections',()=>{
 for(const use of buildingTypes)for(const p of generateLibraryDesigns({...defaults,use})){
  assert.deepEqual(geometryIssues(p,{...defaults,use}),[]);const d=deriveIntelligence(p,{...defaults,use});
  assert.equal(d.fire.unattachedDoors.length,0,p.title);assert.equal(d.fire.connected,p.rooms.length,p.title);assert.ok(p.openings.some(o=>o.kind==='door'));
 }
});

test('split shared walls cover every new room boundary, including short junction segments',()=>{
 for(const use of buildingTypes)for(const p of libraryCandidates({...defaults,use,width:12,depth:15}))for(const room of p.rooms){
  for(const [vertical,coordinate,start,length] of [[true,room.x,room.y,room.h],[true,room.x+room.w,room.y,room.h],[false,room.y,room.x,room.w],[false,room.y+room.h,room.x,room.w]] as [boolean,number,number,number][]){
   const covered=p.walls.filter(w=>w.vertical===vertical&&Math.abs((vertical?w.x:w.y)-coordinate)<1e-6).reduce((sum,w)=>{const a=vertical?w.y:w.x;return sum+Math.max(0,Math.min(start+length,a+w.length)-Math.max(start,a));},0);
   assert.ok(Math.abs(covered-length)<1e-5,`${p.title}: ${room.name}`);
  }
 }
});

test('minimum-size eligibility is enforced without squeezing invalid rooms into small plots',()=>{
 const brief={...defaults,width:8,depth:12,side:2,front:3,rear:3};
 assert.equal(generateLibraryDesigns(brief).length,0);assert.throws(()=>generate(brief),/No supported layout/);
 for(const design of designLibrary){const use=design.uses[0];const b={...defaults,use,width:design.minWidth+3,depth:design.minDepth+5};const candidates=[...libraryCandidates(b),...typedCandidates(b)];assert.ok(candidates.some(p=>p.id===design.id),design.id);for(const p of candidates)assert.deepEqual(geometryIssues(p,b),[]);}
});

test('residential, office and retail types filter incompatible typologies',()=>{
 assert.ok(availableDesigns({...defaults,use:'Shops'}).some(d=>d.id==='retail-showroom'));
 assert.ok(!availableDesigns(defaults).some(d=>d.id==='retail-showroom'));
 assert.ok(availableDesigns({...defaults,use:'Office'}).some(d=>d.id==='office-suite'));
 assert.ok(!availableDesigns({...defaults,use:'Office'}).some(d=>d.id==='apartments-paired'));
});

test('adding layouts preserves old customizations, revisions and selection and is idempotent',()=>{
 const proposals=generate(defaults).slice(0,3);proposals[0].rooms[0].name='My custom living';proposals[0].revision=7;
 const project:Project={version:1,brief:defaults,proposals,selected:2},before=structuredClone(project);
 const next=addLibraryProposals(project);assert.equal(next.proposals.length,6);assert.equal(next.selected,2);assert.deepEqual(next.proposals.slice(0,3),before.proposals);assert.deepEqual(project,before);
 assert.deepEqual(addLibraryProposals(next),next);assert.deepEqual(parseProject(JSON.parse(JSON.stringify(next))),next);
});

test('expanded projects restore the eighth selected proposal and reject indices beyond their count',()=>{
 const project={version:1,brief:defaults,proposals:[...generate(defaults).slice(0,3),...libraryCandidates(defaults)],selected:7};assert.equal(projectSchema.parse(project).selected,7);
 assert.equal(projectSchema.safeParse({...project,selected:8}).success,false);
});

test('source metadata is traceable and every template reference resolves to a researched source',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../references/designs/sources.json',import.meta.url),'utf8'));
 assert.equal(manifest.sources.length,5);const researched=JSON.parse(await readFile(new URL('../references/designs/typology-research.json',import.meta.url),'utf8'));assert.equal(researched.sources.length,4);const ids=new Set([...manifest.sources,...researched.sources].map((s:{id:string})=>s.id));
 for(const design of designLibrary)for(const reference of design.referenceIds)assert.ok(ids.has(reference));
 for(const source of manifest.sources){assert.match(source.sourceUrl,/^https:\/\/commons\.wikimedia\.org\//);assert.ok(source.licenseObserved);assert.ok(source.creator);assert.ok(source.relationship);}
});

test('fractional envelopes retain valid geometry across all uses and new families',()=>{
 for(const use of buildingTypes)for(const width of [12.127,15.555,24.999])for(const depth of [19.127,28.999]){
  const brief={...defaults,use,width,depth,side:1.123,front:2.157,rear:1.333};
  for(const p of generate(brief))assert.deepEqual(geometryIssues(p,brief),[],`${use}: ${p.title}`);
 }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import DxfParser from 'dxf-parser';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { boundary, importLegacy } from '../src/buildingModel.ts';
import { drawingDxf } from '../src/exports/dxf.ts';
import { exportData } from '../src/exports/data.ts';
import { drawingSheets, estimateSheets } from '../src/exports/sheets.ts';
import { estimateWorkbook } from '../src/exports/excel.ts';
function fixture(){const model=importLegacy({version:1,brief:defaults,proposals:[generate(defaults)[0]],selected:0}),d=model.designs[0];const r=model.elements.find(e=>e.type==='room'&&e.floorId===d.floors[1].id)!;if(r.type!=='room')throw Error();r.w-=.15;r.boundary=boundary(r);return {model,designId:d.id,floorId:d.floors[1].id,revisionId:'test-saved-revision'};}
test('DXF parses independently with millimetres, floor-specific room geometry and opening gaps',()=>{
 const input=fixture(),data=exportData(input),parsed=new DxfParser().parseSync(drawingDxf(input))!;
 assert.equal(parsed.header.$INSUNITS,4);assert.ok(parsed.entities.length>100);
 assert.ok(parsed.entities.some(e=>e.layer==='STAIRS'));assert.ok(parsed.entities.some(e=>e.layer==='DOORS'));assert.ok(parsed.entities.some(e=>e.layer==='WINDOWS'));
 const upper=data.floors[1].drawing.rooms[0],offset=(input.model.brief.width+8)*1000;
 assert.ok(parsed.entities.some(e=>e.type==='LINE'&&e.layer==='ROOMS'&&'vertices'in e&&(e.vertices as {x:number;y:number}[]).some(v=>Math.abs(v.x-(offset+upper.x*1000))<1e-5&&Math.abs(v.y+upper.y*1000)<1e-5)));
 assert.ok(parsed.entities.some(e=>e.type==='TEXT'&&'text'in e&&String(e.text).includes('test-saved-revision')));
});
test('drawing sheets include all floors, stair directions, dimensions and escaped names',()=>{
 const input=fixture();input.model.brief.name='<script>alert("x")</script> भवन';const sheets=drawingSheets(input);
 assert.equal(sheets.length,2);assert.match(sheets[0],/width="420mm"/);assert.match(sheets[0],/>UP<\/text>/);assert.match(sheets[1],/>DN<\/text>/);
 assert.match(sheets[1],/1\.00 x|[0-9]+\.[0-9]{2} x [0-9]+\.[0-9]{2} m/);assert.match(sheets[0],/North orientation: not supplied/);assert.match(sheets[0],/&lt;script&gt;/);assert.ok(!sheets[0].includes('<script>'));assert.match(sheets[0],/भवन/);assert.match(sheets[0],/test-saved-revision/);
 const report=estimateSheets(input);assert.ok(report.length>=2);assert.ok(report.some(p=>p.includes('ROOM AREA SCHEDULE')));
});
test('Excel contains numeric costs, every actual room, revision and plain-text user names',async()=>{
 const input=fixture(),room=input.model.elements.find(e=>e.type==='room')!;if(room.type!=='room')throw Error();room.name='=HYPERLINK("malicious")';
 const bytes=await estimateWorkbook(input),files=unzipSync(bytes),summary=strFromU8(files['xl/worksheets/sheet1.xml']),rooms=strFromU8(files['xl/worksheets/sheet2.xml']);
 assert.ok(summary.includes(`<v>${exportData(input).totals.cost}</v>`));assert.equal((rooms.match(/<row r=/g)??[]).length,15);
 assert.ok(rooms.includes('=HYPERLINK(&quot;malicious&quot;)'));assert.ok(!rooms.includes('<f>'));
 assert.ok(strFromU8(files['xl/worksheets/sheet4.xml']).includes('test-saved-revision'));assert.ok(files['xl/styles.xml']);
});
test('exporting preserves saved geometry and rejects a missing floor',()=>{
 const input=fixture(),before=JSON.stringify(input);drawingSheets(input);drawingDxf(input);estimateSheets(input);assert.equal(JSON.stringify(input),before);assert.throws(()=>exportData({...input,floorId:'missing'}),/Choose a saved/);
});

import {allDrawingSheets} from '../src/exports/drawingPackage.ts';
import {engineeringFixture} from './fixtures/engineering.ts';
import {architectureBasis} from '../src/engineering/structure.ts';

test('complete A3 set follows saved floors, current services and structural revision',()=>{
 const {model,design,structure}=engineeringFixture();
 const input={model,designId:design.id,floorId:design.floors[0].id,revisionId:'set-test'};
 model.engineering={structures:[{input:structure,basis:architectureBasis(model,design.id)}],services:[]};
 const before=JSON.stringify(model);
 const pages=allDrawingSheets(input);
 assert.equal(JSON.stringify(model),before);
 for(const [i,page] of pages.entries()){
  assert.match(page.svg,/width="420mm" height="297mm"/);
  assert.ok(page.svg.includes('Sheet '+(i+1)+' / '+pages.length));
 }
 for(const floor of design.floors){
  for(const prefix of ['Floor plan','Detailed plan','Furniture','MEP','Column and beam layout'])
   assert.equal(pages.filter(s=>s.title===prefix+' - '+floor.name).length,1);
 }
 assert.ok(pages.some(s=>s.svg.includes('Saved structural grid')));
 assert.ok(pages.some(s=>s.title.startsWith('Reinforcement')));
 assert.ok(pages.some(p=>p.code==='S-201'));
 assert.ok(pages.some(p=>p.code==='E-101'));
 assert.ok(pages.some(p=>p.code==='P-101'));
 model.engineering.structures[0].basis='older revision';
 const stale=allDrawingSheets(input);
 assert.ok(stale.some(s=>s.svg.includes('Previous grid is stale')));
 assert.ok(!stale.some(s=>s.title.startsWith('Reinforcement')));
 assert.ok(!stale.some(p=>p.code==='S-201'));
});

import {openingMarks} from '../src/exports/drafting.ts';
import {buildingTypes} from '../src/model.ts';
test('drawing register references, openings and both cuts follow each building type',()=>{
 for(const use of buildingTypes){
  const brief={...defaults,use,floors:1};
  const model=importLegacy({version:1,brief,proposals:[generate(brief)[0]],selected:0});
  const d=model.designs[0],input={model,designId:d.id,floorId:d.floors[0].id,revisionId:'draft'};
  const pages=allDrawingSheets(input),codes=new Set(pages.map(p=>p.code));
  assert.equal(codes.size,pages.length);
  assert.equal(pages[0].code,'G-001');
  assert.ok(!codes.has('S-201'));
  for(const code of ['A-101','A-150','A-301','A-302','S-101']){
   assert.ok(codes.has(code));
   assert.ok(pages[0].svg.includes(code));
  }
  const plan=pages.find(s=>s.code==='A-101')!.svg;
  assert.match(plan,/A-301/);
  assert.match(plan,/A-302/);
  const marks=openingMarks(exportData(input).floors[0].drawing);
  const schedules=pages.filter(s=>s.code?.startsWith('A-401'));
  const entities=new DxfParser().parseSync(drawingDxf(input))!.entities;
  assert.ok(entities.some(e=>e.type==='ARC'));
  for(const {mark} of marks){
   assert.ok(plan.includes('>'+mark+'</text>'));
   assert.equal(schedules.filter(s=>s.svg.includes('>'+mark+'</text>')).length,1);
   assert.ok(entities.some(e=>e.type==='TEXT'&&'text' in e&&e.text===mark));
  }
 }
});

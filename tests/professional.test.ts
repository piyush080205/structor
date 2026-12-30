import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { defaults } from '../src/model.ts';
import { generate } from '../src/engine.ts';
import { importLegacy, validateModel } from '../src/buildingModel.ts';
import { unionArea, detachImportedEvidence, measuredItems, manualBill, beamCalculation, canonicalDesign, designSignature, professionalReadiness } from '../src/professional.ts';
import { applyOperations } from '../server/changes.ts';
import { takeoffSchema, documentCategories, type BeamCase } from '../src/professionalSchema.ts';
import { estimateWorkbook } from '../src/exports/excel.ts';
import { unzipSync, strFromU8 } from 'fflate';
const fixture=()=>importLegacy({version:1,brief:defaults,proposals:[generate(defaults)[0]],selected:0});
const beam=(designId:string):BeamCase=>({id:crypto.randomUUID(),designId,name:'Analytical beam',span:4,widthMM:200,depthMM:400,elasticModulusGPa:200,densityKNm3:0,deadLoadKNm:10,liveLoadKNm:0,deadFactor:1,liveFactor:1,source:'Independent analytical fixture'});
const settings=(designId:string)=>({designId,wallHeight:3,wallThickness:.2,doorHeight:2,windowHeight:1,windowSill:1,rateSource:'Synthetic test quotation',rates:{masonry:100,flooring:null,doors:0,windows:null}});
test('wall intersections are measured as a union, not double-counted',()=>{assert.ok(Math.abs(unionArea([{x:0,y:0,w:4,h:.2},{x:0,y:0,w:.2,h:3}])-1.36)<1e-10);});
test('wall volume deducts door/window voids and rejects opening heights exceeding walls',()=>{
 const model=fixture(),d=model.designs[0];d.floors=d.floors.slice(0,1);model.elements=[{id:crypto.randomUUID(),designId:d.id,floorId:d.floors[0].id,locked:false,type:'wall',x:2,y:2,length:4,vertical:false,roomIds:[]}];const wall=model.elements[0];model.elements.push({id:crypto.randomUUID(),designId:d.id,floorId:wall.floorId,locked:false,type:'door',wallId:wall.id,width:1,offset:1});const bill=measuredItems(model,d.id,settings(d.id));assert.ok(Math.abs(bill.items[0].quantity-2)<1e-9);assert.equal(bill.items[0].amount,200);assert.equal(bill.items[1].rate,null);assert.equal(bill.unpriced,2);assert.ok(bill.missing.some(s=>s.includes('reinforcement')));assert.equal(takeoffSchema.safeParse({...settings(d.id),windowHeight:3}).success,false);
});
test('beam reactions, equilibrium, moment, deflection and units match an analytical case',()=>{
 const result=beamCalculation(beam(crypto.randomUUID()));assert.equal(result.reactionKN,20);assert.equal(result.maxMomentKNm,20);assert.equal(result.maxShearKN,20);assert.ok(Math.abs(result.secondMomentM4-.0010666666666666667)<1e-12);assert.ok(Math.abs(result.serviceDeflectionMM-.15625)<1e-10);assert.ok(Math.abs(result.elasticStressMPa-3.75)<1e-10);assert.equal(result.reactionKN*2,result.factoredLoadKNm*4);
 const loaded=beamCalculation({...beam(crypto.randomUUID()),densityKNm3:25});assert.ok(Math.abs(loaded.selfWeightKNm-2)<1e-10);
});
test('non-finite structural inputs and impossible settings are rejected',()=>{assert.throws(()=>beamCalculation({...beam(crypto.randomUUID()),span:NaN}));assert.throws(()=>beamCalculation({...beam(crypto.randomUUID()),elasticModulusGPa:0}));});
test('fingerprints survive JSONB key reordering and exclude document/settings additions',async()=>{
 const m=fixture(),d=m.designs[0],signature=await designSignature(m,d.id),reverse=(v:any):any=>Array.isArray(v)?v.map(reverse):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).reverse().map(([k,v])=>[k,reverse(v)])):v;
 assert.equal(signature,await designSignature(reverse(m),d.id));assert.equal(signature,createHash('sha256').update(canonicalDesign(m,d.id)).digest('hex'));
 const result=applyOperations(m,d.id,[{kind:'takeoff_settings',settings:settings(d.id)}]);assert.equal(signature,await designSignature(result.model,d.id));
});
test('saved beam and measurement inputs validate, export and remain revision-aware',async()=>{
 const m=fixture(),d=m.designs[0],b=beam(d.id),original=JSON.stringify(m),result=applyOperations(m,d.id,[{kind:'takeoff_settings',settings:settings(d.id)},{kind:'beam_case',input:b}]);assert.equal(JSON.stringify(m),original);validateModel(JSON.parse(JSON.stringify(result.model)));assert.equal(result.model.professional?.beams[0].basisSignature,await designSignature(m,d.id));
 const changed=applyOperations(result.model,d.id,[{kind:'rename_room',id:m.elements.find(e=>e.type==='room')!.id,name:'Changed label'}]);assert.notEqual(changed.model.professional?.beams[0].basisSignature,await designSignature(changed.model,d.id));
 const bytes=await estimateWorkbook({model:result.model,designId:d.id,floorId:d.floors[0].id,revisionId:'professional-test'}),files=unzipSync(bytes),workbook=strFromU8(files['xl/workbook.xml']);assert.match(workbook,/Measured items/);assert.match(workbook,/Beam calculations/);assert.match(workbook,/Measurement details/);
});
test('all supplied document categories still do not manufacture verified approval',async()=>{
 const m=fixture(),d=m.designs[0],signature=await designSignature(m,d.id);const next=applyOperations(m,d.id,documentCategories.map(category=>({kind:'professional_document',category,assetId:crypto.randomUUID(),title:'Reported evidence',reference:'User supplied reference, not independently verified',recordedBy:'Test owner'}))).model;
 const status=professionalReadiness(next,d.id,signature);assert.equal(status.missing.length,0);assert.equal(status.approvalVerified,false);assert.equal(status.constructionReady,false);assert.equal(status.documents[0].current,true);
 const changed=structuredClone(next);changed.brief.width+=1;assert.equal(professionalReadiness(changed,d.id,await designSignature(changed,d.id)).documents[0].current,false);
});

test('additional measured work has reproducible dimensions and excludes stale amounts',async()=>{
 const m=fixture(),d=m.designs[0],input={id:crypto.randomUUID(),designId:d.id,description:'Foundation concrete',specification:'User-supplied concrete specification',unit:'m³',count:2,length:4,width:3,depth:.3,massEach:null,deduction:.2,rate:500,source:'Synthetic structural drawing reference'};
 const result=applyOperations(m,d.id,[{kind:'measured_item',input}]),bill=manualBill(result.model,d.id,await designSignature(result.model,d.id));assert.ok(Math.abs(bill.items[0].quantity-7)<1e-10);assert.equal(bill.pricedSubtotal,3500);validateModel(result.model);
 const changed=applyOperations(result.model,d.id,[{kind:'rename_room',id:m.elements.find(e=>e.type==='room')!.id,name:'New plan label'}]),stale=manualBill(changed.model,d.id,await designSignature(changed.model,d.id));assert.equal(stale.pricedSubtotal,0);assert.equal(stale.stale,1);assert.throws(()=>applyOperations(m,d.id,[{kind:'measured_item',input:{...input,deduction:8}}]),/Deduction exceeds/);
});

test('restored backups preserve evidence provenance without pretending files were restored',async()=>{
 const m=fixture(),d=m.designs[0],file=crypto.randomUUID(),saved=applyOperations(m,d.id,[{kind:'professional_document',category:'survey',assetId:file,title:'Site survey',reference:'Synthetic survey reference',recordedBy:'Test recorder'}]).model;
 const restored=detachImportedEvidence(saved);validateModel(restored);assert.equal(saved.professional?.documents[0].assetId,file);assert.equal(restored.professional?.documents[0].assetId,null);assert.equal(restored.professional?.documents[0].sourceAssetId,file);assert.ok(professionalReadiness(restored,d.id,await designSignature(restored,d.id)).missing.includes('survey'));
});

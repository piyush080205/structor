import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeSceneGeometry } from '../src/homeSceneGeometry.ts';
import { generate } from '../src/engine.ts';
import { defaults, buildingTypes } from '../src/model.ts';
for(const use of buildingTypes)test(`${use}: homepage mesh contains finite, shaded 3D floors`,()=>{
 const brief={...defaults,use},p=generate(brief)[0],before=JSON.stringify(p),mesh=homeSceneGeometry(p,brief);
 assert.ok(mesh.positions.length>10000);assert.equal(mesh.positions.length%9,0);assert.equal(mesh.positions.length,mesh.normals.length);assert.equal(mesh.positions.length,mesh.colors.length);assert.equal(mesh.positions.length,mesh.parts.length);
 for(const array of [mesh.positions,mesh.normals,mesh.colors,mesh.parts])assert.ok(array.every(Number.isFinite));
 assert.ok(mesh.parts.some((n,i)=>i%3===2&&n===1));assert.ok(mesh.parts.some((n,i)=>i%3===1&&n>0));
 for(let i=0;i<mesh.normals.length;i+=3)assert.ok(Math.abs(Math.hypot(mesh.normals[i],mesh.normals[i+1],mesh.normals[i+2])-1)<1e-5);
 assert.equal(JSON.stringify(p),before);
});

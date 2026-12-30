import {test} from 'node:test';
import assert from 'node:assert/strict';
import {surfaceSample,surfacePixels,surfaceTiles,type SurfaceKind} from '../src/finishedMaterials.ts';
test('original finish maps are deterministic, finite and valid color/non-color data',()=>{
 for(const kind of Object.keys(surfaceTiles) as SurfaceKind[]){const a=surfacePixels(kind,32),b=surfacePixels(kind,32);assert.deepEqual(a,b);assert.equal(a.color.length,32*32*4);assert.equal(a.tile,surfaceTiles[kind]);for(let y=-1;y<2;y+=.17)for(let x=-1;x<2;x+=.19){const p=surfaceSample(kind,x,y);for(const v of Object.values(p))assert.ok(Number.isFinite(v)&&v>=0&&v<=1);}assert.equal(a.color[3],255);assert.ok(new Set(a.color).size>8);}
});
test('brick joints are recessed and stagger by half a brick on alternate rows',()=>{
 const row0=surfaceSample('brick',.001,.04),body0=surfaceSample('brick',.12,.04),row1=surfaceSample('brick',.001,.12),joint1=surfaceSample('brick',.129,.12);assert.ok(row0.height<body0.height);assert.ok(row1.height>joint1.height);assert.ok(row0.roughness>body0.roughness);
});
test('paving has 600 mm joints and timber grain has stronger variation across the grain',()=>{
 assert.ok(surfaceSample('paving',.001,.25).height<surfaceSample('paving',.25,.25).height);assert.ok(surfaceSample('paving',.601,.25).height<surfaceSample('paving',.85,.25).height);
 const grain=surfaceSample('timber',.24,.4),along=surfaceSample('timber',.24,.401),across=surfaceSample('timber',.241,.4);assert.ok(Math.abs(grain.color-along.color)<Math.abs(grain.color-across.color));
});

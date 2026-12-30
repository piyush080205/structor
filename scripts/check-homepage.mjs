// Render the real homepage and data diagrams without a browser or listening server.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const result=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
 import React from 'react';
 import { renderToStaticMarkup } from 'react-dom/server';
 import assert from 'node:assert/strict';
 import HomePage, { ConceptIllustration } from './src/HomePage.tsx';
 import { buildingTypes, defaults } from './src/model.ts';
 import { generate } from './src/engine.ts';
 console.error=(...values)=>{throw new Error(values.map(String).join(' '));};
 const html=renderToStaticMarkup(<HomePage/>);
 assert.equal((html.match(/<h1\\b/g)||[]).length,1);
 assert.ok((html.match(/href="#\\/workspace"/g)||[]).length>=4);
 const ids=[...html.matchAll(/\\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length,'Section IDs must be unique');
 for(const anchor of [...html.matchAll(/href="#([^"]*)"/g)].map(m=>m[1])){
  if(!anchor.startsWith('/'))assert.ok(ids.includes(anchor),'Missing anchor '+anchor);
 }
 assert.ok(html.includes('aria-label="Main navigation"'));
 assert.ok(html.includes('aria-label="Example building use"'));
 assert.ok(html.includes('aria-pressed="true"'));
 assert.ok(html.includes('Sign in to save your project.'));
 assert.ok(html.includes('shared with the design assistant to prepare your suggestion'));
 assert.ok(!/(?:^|[^a-z])(?:groq|unverified|API key|harness|schema)(?:$|[^a-z])/i.test(html.replace(/<[^>]*>/g,'')));
 assert.ok(html.includes('Courtyard family home'));
 assert.ok(html.includes(generate(defaults).length+' alternatives on the example plot'));
 assert.ok(!html.includes('NaN'));assert.ok(!html.includes('Infinity'));
 let diagrams=0;
 for(const use of buildingTypes){const brief={...defaults,use};for(const proposal of generate(brief))for(const view of ['2d','3d']){
  const diagram=renderToStaticMarkup(<ConceptIllustration proposal={proposal} brief={brief} view={view}/>);
  assert.ok(diagram.includes('<svg'));assert.ok(diagram.includes('role="img"'));assert.ok(diagram.includes(proposal.title));
  assert.ok(!diagram.includes('NaN'));assert.ok(!diagram.includes('Infinity'));
  if(view==='3d')assert.ok(diagram.includes('<polygon'));
  else assert.ok(diagram.includes('layout preview'));
  diagrams++;
 }}
 console.log('Homepage structure, section links, workspace CTAs and '+diagrams+' layout/view diagrams passed. No browser or server used.');
`},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',loader:{'.css':'empty'},external:['react','react/*','react-dom/server','zod'],logLevel:'silent'});
process.stdout.write(execFileSync(process.execPath,['--input-type=commonjs'],{cwd:root,input:result.outputFiles[0].text,encoding:'utf8'}));

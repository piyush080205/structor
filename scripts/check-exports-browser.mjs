// Isolated synthetic export checks; no signed-in browser profile or saved project is read.
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url)),temp=await mkdtemp(join(tmpdir(),'structor-export-browser-'));
const chrome=process.env.CHROME_BINARY??(process.platform==='linux'?'chromium':'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
let child,ws,server;const pending=new Map();let sequence=0;
try{
 const bundle=await build({stdin:{resolveDir:root,loader:'ts',contents:`
 import {defaults} from './src/model.ts';import{generate}from './src/engine.ts';import{importLegacy}from './src/buildingModel.ts';
 import{downloadExport}from './src/exports/download.ts';import{PDFDocument}from 'pdf-lib';
 import {unzipSync} from 'fflate';
 import{designSignature}from './src/professional.ts';
 import{generateMep}from './src/mep.ts';
 import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import ProjectDelivery from './src/workspace/ProjectDelivery.tsx';
 const output=document.getElementById('result');
 const assert=(value,message)=>{if(!value)throw new Error(message);};
 (async()=>{const model=importLegacy({version:1,brief:{...defaults,name:'Export check भवन'},proposals:[generate(defaults)[0]],selected:0}),design=model.designs[0],input={model,designId:design.id,floorId:design.floors[1].id,revisionId:'browser-fixture-revision'};
 const urls=new Map(),files=[],original=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{const url=original(blob);urls.set(url,blob);return url;};
 HTMLAnchorElement.prototype.click=function(){files.push({name:this.download,blob:urls.get(this.href)});};
 const results=[];
 for(const format of ['drawings-pdf','dxf','estimate-xlsx','estimate-pdf','png','json']){
  await downloadExport(format,input);const file=files.at(-1);assert(file?.blob,'No file generated for '+format);const bytes=new Uint8Array(await file.blob.arrayBuffer());assert(bytes.length>100,'Empty '+format);
  if(format.includes('pdf')){assert(new TextDecoder().decode(bytes.slice(0,4))==='%PDF','Invalid PDF');const pdf=await PDFDocument.load(bytes);assert(pdf.getPageCount()===2,'Expected two '+format+' pages');assert(Math.abs(pdf.getPage(0).getWidth()-420/25.4*72)<.01,'Wrong A3 paper size');}
  if(format==='png'){assert(bytes[0]===137&&bytes[1]===80,'Invalid PNG');assert(file.name.includes('Floor 1'),'Wrong PNG floor');const image=await createImageBitmap(file.blob);assert(image.width===Math.round(420/25.4*200),'PNG not high resolution');image.close();}
  if(format==='estimate-xlsx')assert(bytes[0]===80&&bytes[1]===75,'Invalid XLSX container');
  if(format==='json')assert(JSON.parse(await file.blob.text()).version===2,'Invalid backup');
  if(format==='dxf')assert((await file.blob.text()).includes('EOF'),'Invalid DXF');
  results.push({format,bytes:bytes.length,name:file.name});
 }


 const singleBrief={...defaults,floors:1};
 const single=importLegacy({version:1,brief:singleBrief,proposals:[generate(singleBrief)[0]],selected:0});
 const singleDesign=single.designs[0];
 for(const format of ['all-pdf','all-zip']){
  await downloadExport(format,{model:single,designId:singleDesign.id,floorId:singleDesign.floors[0].id,revisionId:'single-floor'});
  const file=files.at(-1),bytes=new Uint8Array(await file.blob.arrayBuffer());
  const zip=format==='all-zip',docs=zip?Object.values(unzipSync(bytes)):[bytes];
  assert(docs.length===(zip?16:1),'Wrong number of output files');
  for(const data of docs){
   const pdf=await PDFDocument.load(data);
   assert(pdf.getPageCount()===(zip?1:16),'Wrong sheet count');
   for(const page of pdf.getPages())assert(Math.abs(page.getWidth()-420/25.4*72)<.01&&Math.abs(page.getHeight()-297/25.4*72)<.01,'Expected A3 landscape');
  }
  results.push({format,bytes:bytes.length,name:file.name});
 }
 const routed=structuredClone(model);routed.mepLayouts=[generateMep(routed,design.id)];const routedInput={...input,model:routed,includeMep:true};
 for(const format of ['drawings-pdf','png','dxf','estimate-xlsx']){await downloadExport(format,routedInput);const file=files.at(-1),bytes=new Uint8Array(await file.blob.arrayBuffer());assert(bytes.length>100,'Empty MEP export');if(format==='drawings-pdf'){const pdf=await PDFDocument.load(bytes);assert(pdf.getPageCount()===4,'Saved MEP must append a sheet for each floor');}if(format==='png'){assert(file.name.includes('-MEP.png'),'MEP image must be named distinctly');const image=await createImageBitmap(file.blob);assert(image.width===Math.round(420/25.4*200),'MEP PNG not high resolution');image.close();}if(format==='dxf')assert((await file.blob.text()).includes('MEP_ELECTRICAL'),'Saved MEP CAD layers missing');if(format==='estimate-xlsx')assert(bytes[0]===80&&bytes[1]===75,'Invalid MEP workbook');results.push({format:'mep-'+format,bytes:bytes.length,name:file.name});}

 const host=document.createElement('main');host.className='project-workspace';document.body.append(host);const pause=()=>new Promise(r=>setTimeout(r,25));let captured=null;
 function Guided(){const[stage,setStage]=useState('layout');return React.createElement(ProjectDelivery,{model,designId:design.id,projectId:'00000000-0000-4000-8000-000000000001',stage,setStage,busy:false,propose:ops=>{captured=ops;},assets:[{id:'00000000-0000-4000-8000-000000000002',original_name:'Synthetic survey.pdf'}],upload:()=>{},downloadReport:()=>{}});}
 flushSync(()=>createRoot(host).render(React.createElement(Guided)));await pause();
 const step=async name=>{[...host.querySelectorAll('nav button')].find(b=>b.textContent.includes(name)).click();await pause();};
 const fill=async(label,value)=>{const control=[...host.querySelectorAll('label')].find(l=>l.textContent.startsWith(label))?.querySelector('input,textarea,select');assert(control,'Missing field '+label);const proto=control instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:control instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(control,value);control.dispatchEvent(new Event(control instanceof HTMLSelectElement?'change':'input',{bubbles:true}));await pause();};
 await step('Item-wise costs');for(const[label,value]of [['Wall height','3'],['Wall thickness','230'],['Door height','2.1'],['Window height','1.2'],['Window sill','0.9'],['Wall material','1000'],['Where do these rates','Synthetic quotation']])await fill(label,value);
 host.querySelector('form[aria-label="Wall measurement settings"]').requestSubmit();await pause();assert(captured?.[0]?.kind==='takeoff_settings','Cost form did not prepare a proposal');assert(captured[0].settings.wallThickness===.23,'Wall mm/m conversion failed');assert(captured[0].settings.rates.flooring===null,'Unknown rates became zero');const savedSettings=captured[0].settings;
 host.querySelector('details summary').click();await pause();for(const[label,value]of [['Work description','Foundation concrete'],['Number of identical','2'],['Length (m)','4'],['Width (m)','3'],['Depth / thickness','0.3'],['Deduction','0.2'],['Rate (INR/','500'],['Material and work','Concrete specification from structural drawing'],['Measurement drawing','Synthetic drawing reference']])await fill(label,value);
 host.querySelector('form[aria-label="Additional measured item"]').requestSubmit();await pause();assert(captured?.[0]?.kind==='measured_item','Manual measured item did not prepare a proposal');assert(captured[0].input.depth===.3,'Measured dimensions changed');const savedMeasuredItem=captured[0].input;
 await step('Engineer checks');host.querySelector('details summary').click();await pause();for(const[label,value]of [['Span between','4'],['Section width','200'],['Section depth','400'],['Elastic modulus','200'],['Material unit weight','25'],['Additional dead','10'],['Live line load','0'],['Dead-load factor','1'],['Live-load factor','1'],['Drawing / load','Synthetic engineering inputs']])await fill(label,value);
 host.querySelector('form[aria-label="Beam calculation inputs"]').requestSubmit();await pause();assert(captured?.[0]?.kind==='beam_case','Engineering form did not prepare a proposal');assert(captured[0].input.span===4,'Wrong beam input');const savedBeam=captured[0].input,basisSignature=await designSignature(model,design.id);model.professional={takeoffs:[savedSettings],beams:[{...savedBeam,basisSignature}],manualItems:[{input:savedMeasuredItem,basisSignature}],documents:[]};await step('My plan');await step('Engineer checks');assert(host.textContent.includes('Maximum moment'),'Saved calculation did not render');[...host.querySelectorAll('button')].find(b=>b.textContent==='Edit calculation inputs').click();await pause();assert([...host.querySelectorAll('label')].find(l=>l.textContent.startsWith('Span between')).querySelector('input').value==='4','Editing beam did not preserve input');
 await step('Approval documents');await fill('Attached file','00000000-0000-4000-8000-000000000002');await fill('Document title','Synthetic site survey');await fill('Recorded by','Synthetic owner');await fill('Reference, issuer','Survey reference for test only');host.querySelector('form[aria-label="Document reference"]').requestSubmit();await pause();assert(captured?.[0]?.kind==='professional_document','Evidence form did not prepare a proposal');assert(host.textContent.includes('not independently verified approvals'),'Approval evidence was presented as verified');
 host.querySelector('form[aria-label="Planning site facts"]').closest('details').open=true;
 await fill('Which local authority','smc');await fill('Ward, mouza','Synthetic ward 1 / plot 2');await fill('Measured roadside','5.9');await fill('Measured access','2.4');await fill('Survey or record','Synthetic survey, 30 December 2026');
 host.querySelector('form[aria-label="Planning site facts"]').requestSubmit();await pause();assert(captured?.[0]?.kind==='planning_facts','Planning form did not prepare a proposal');assert(captured[0].facts.frontageM===5.9,'Frontage changed');model.professional.planningFacts=[captured[0].facts];await step('My plan');await step('Approval documents');assert(host.textContent.includes('Below published baseline'),'Planning baseline concern did not render');assert(host.textContent.includes('Draft · not an operative control'),'Draft rules not distinguished');
 host.querySelector('.siliguri-browse').open=true;await fill('Find a rule','headroom');assert(host.querySelectorAll('.siliguri-rules .siliguri-rule').length===1,'Rulebook filter failed');await fill('Find a rule','');
 const originalFetch=window.fetch;window.fetch=async(url,options)=>{assert(String(url).endsWith('/planning-question'),'Unexpected rulebook endpoint');const request=JSON.parse(options.body);assert(request.designId===design.id,'Wrong design sent');return Response.json({version:'fixture',status:'matched',scope:'smc',message:'Synthetic curated result',entries:[{rule:{id:'SMC-FRONTAGE',title:'Roadside plot frontage',summary:'Synthetic response; application resolves trusted content',sourceId:'smc-building'},check:{state:'outside-published-guidance'}}]});};
 await fill('What would you','What frontage is needed?');host.querySelector('form[aria-label="Ask the Siliguri rulebook"]').requestSubmit();await pause();await pause();assert(host.querySelector('.siliguri-answer').textContent.includes('Roadside plot frontage'),'Rulebook answer missing');window.fetch=originalFetch;host.querySelector('.siliguri-browse').open=false;
 results.push({format:'guided UI forms',bytes:0,name:'costs, calculations, evidence and Siliguri rulebook'});
 output.textContent=JSON.stringify({passed:true,results});})().catch(error=>output.textContent=JSON.stringify({passed:false,error:error.stack??error.message}));
 `},bundle:true,write:false,loader:{'.css':'empty'},platform:'browser',format:'iife',logLevel:'silent'});
 const css=(await readFile(join(root,'src/style.css'),'utf8')).replace(/@import[^;]+;/g,'')+'\n'+await readFile(join(root,'src/workspace.css'),'utf8');
 await writeFile(join(temp,'index.html'),`<!doctype html><meta charset="utf-8"><style>${css} #result{display:none}</style><pre id="result"></pre><script>${bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script>`);
 child=spawn(chrome,['--headless','--disable-background-networking','--disable-extensions','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${join(temp,'profile')}`,'about:blank'],{stdio:'ignore'});
 child.on('error',error=>console.error(error.message));
 let port;const deadline=Date.now()+180000;
 while(Date.now()<deadline){try{port=(await readFile(join(temp,'profile','DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await new Promise(r=>setTimeout(r,100));}}
 if(!port)throw new Error('Could not start isolated Chrome. Set CHROME_BINARY to a Chromium executable.');
 const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json(),target=targets.find(t=>t.type==='page');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 ws.onmessage=event=>{const msg=JSON.parse(event.data);if(msg.id){const handler=pending.get(msg.id);pending.delete(msg.id);if(msg.error)handler?.reject(new Error(msg.error.message));else handler?.resolve(msg.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const html=await readFile(join(temp,'index.html'));
 server=createServer((req,res)=>{
  if(req.url!=='/'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);
 });
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
 let result;
 while(Date.now()<deadline){try{const response=await send('Runtime.evaluate',{expression:"document.getElementById('result')?.textContent",returnByValue:true});if(response.result?.value){result=JSON.parse(response.result.value);break;}}catch{}await new Promise(r=>setTimeout(r,300));}
 if(!result?.passed)throw new Error(result?.error??'Export checks timed out.');
 await send('Emulation.setDeviceMetricsOverride',{width:430,height:932,deviceScaleFactor:1,mobile:false});
 const mobile=await send('Runtime.evaluate',{expression:'document.documentElement.scrollWidth<=window.innerWidth+2',returnByValue:true});if(!mobile.result?.value)throw new Error('Guided approval screen overflows the mobile viewport.');
 if(process.env.EXPORT_UI_SCREENSHOT){await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});const screenshot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(process.env.EXPORT_UI_SCREENSHOT,Buffer.from(screenshot.data,'base64'));}
 console.log('Browser export and guided workflow checks passed:',result.results.map(r=>`${r.format} (${r.bytes} bytes)`).join(', '));
}finally{server?.close();ws?.close();if(child&&child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>{const timer=setTimeout(r,3000);child.once('exit',()=>{clearTimeout(timer);r();});});}await rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:100});}

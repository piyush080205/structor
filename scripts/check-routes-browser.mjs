import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {join,extname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Run `npm run build` first. Use a fresh browser profile and the production
// chunks to check route loading without signing in or changing project data.
const dist=fileURLToPath(new URL('../dist/',import.meta.url)).replace(/[\\/]$/,''),temp=await mkdtemp(join(tmpdir(),'structor-routes-'));
const server=createServer(async(req,res)=>{
 try {
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=resolve(dist,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(dist+'\\')&&!file.startsWith(dist+'/')){res.writeHead(403).end();return;}
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg'})[extname(file)]??'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}/`;
let browser,ws;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try {
 const binary=process.env.CHROME_BINARY??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
 browser=spawn(binary,['--headless','--disable-background-networking','--disable-extensions','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${temp}`,'about:blank'],{stdio:'ignore',windowsHide:true});
 browser.on('error',error=>console.error('Chrome could not start. Set CHROME_BINARY. '+error.message));
 let port;
 for(let i=0;i<100;i++){try{port=(await readFile(join(temp,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await delay(100);}}
 assert.ok(port,'Chrome startup failed');
 const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
 ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map(),requests=[],errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(Error(m.error.message)):p?.resolve(m.result);}else if(m.method==='Network.requestWillBeSent')requests.push(m.params.request.url);else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result?.value;};
 const until=async expression=>{for(let i=0;i<150;i++){if(await evaluate(expression))return;await delay(100);}throw Error('Timed out: '+expression);};
 await send('Network.enable');await send('Runtime.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:url+'#/workspace'});
 await until("!!document.querySelector('.workspace-auth-card')");
 assert.ok(!requests.some(u=>u.includes('/HomePage-')),'Workspace loaded homepage assets');
 assert.ok(!requests.some(u=>u.includes('/finishedRenderer-')),'Sign-in loaded the 3D renderer');
 const workspaceScripts=requests.filter(u=>u.startsWith(url)&&u.endsWith('.js'));
 await evaluate("location.hash='#designs'");
 await until("!!document.querySelector('#designs') && Math.abs(document.querySelector('#designs').getBoundingClientRect().top)<100");
 assert.ok(requests.some(u=>u.includes('/HomePage-')),'Homepage did not load on navigation');
 await evaluate("location.hash='#/workspace'");
 await until("!!document.querySelector('.workspace-auth-card') && scrollY===0");
 await evaluate("location.hash='#product-demo'");
 await until("!!document.querySelector('#product-demo') && Math.abs(document.querySelector('#product-demo').getBoundingClientRect().top)<100");
 await send('Page.navigate',{url:url+'#designs'});
 await until("!!document.querySelector('#designs') && Math.abs(document.querySelector('#designs').getBoundingClientRect().top)<100");
 assert.deepEqual(errors,[]);
 console.log('Production route checks passed: direct workspace skips homepage and 3D renderer; cold homepage section links, workspace return, and cached section navigation scroll correctly.');
 console.log('Workspace JavaScript: '+workspaceScripts.map(u=>u.split('/').at(-1)).join(', '));
}finally{
 ws?.close();browser?.kill();server.close();
 await delay(1000);await rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:100});
}

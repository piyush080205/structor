import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError } from '../src/projectClient.ts';
test('interrupted connections show a recovery action instead of raw browser errors',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>{throw new TypeError('Failed to fetch');};
 try{await assert.rejects(()=>api('/projects'),(error:unknown)=>error instanceof ApiError&&error.status===0&&/Reconnect/.test(error.message)&&!/Failed to fetch/.test(error.message));}finally{globalThis.fetch=original;}
});
test('expired sessions remain distinguishable from storage connection failures',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({message:'Sign in to open your projects.'}),{status:401,headers:{'Content-Type':'application/json'}});
 try{await assert.rejects(()=>api('/projects'),(error:unknown)=>error instanceof ApiError&&error.status===401&&/Sign in/.test(error.message));}finally{globalThis.fetch=original;}
});
test('successful but incomplete service responses are recoverable errors',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>new Response('not JSON');
 try{await assert.rejects(()=>api('/projects'),(error:unknown)=>error instanceof ApiError&&error.status===503&&/incomplete response/.test(error.message));}finally{globalThis.fetch=original;}
});
test('cancelled navigation does not become a connection-loss message',async()=>{
 const original=globalThis.fetch,controller=new AbortController();controller.abort();globalThis.fetch=async()=>{throw new DOMException('Navigation cancelled','AbortError');};
 try{await assert.rejects(()=>api('/projects',undefined,{signal:controller.signal}),{name:'AbortError'});}finally{globalThis.fetch=original;}
});
test('workspace requests retain the owner session cookie and validated service values',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async(_url,request)=>{assert.equal(request?.credentials,'include');return new Response(JSON.stringify({signedIn:true}));};
 try{assert.deepEqual(await api('/session'),{signedIn:true});}finally{globalThis.fetch=original;}
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/model.ts';
import { generate, checks } from '../src/engine.ts';
import { checkForDisplay, checkStatusLabel, messageForDisplay } from '../src/uiCopy.ts';

test('plain-language review copy preserves every underlying check status and source',()=>{
 const original=checks(generate(defaults)[0],defaults),before=structuredClone(original);
 const display=original.map(checkForDisplay);
 assert.deepEqual(original,before);
 for(let i=0;i<display.length;i++){assert.equal(display[i].status,original[i].status);assert.equal(display[i].source,original[i].source);assert.doesNotMatch(display[i].detail,/unverified|not verified|API|schema|Groq/i);}
 assert.equal(display.filter(c=>c.status==='pass').length,1);
 assert.equal(checkStatusLabel('unverified'),'To review');
});

test('a failed layout retains its room-specific conflict for correction',()=>{
 const check={label:'Geometry integrity',status:'fail' as const,detail:'Kitchen overlaps Bath.'};
 assert.equal(checkForDisplay(check).detail,check.detail);assert.equal(checkStatusLabel(check.status),'Needs attention');
});

test('connection and configuration failures have useful copy without provider diagnostics',()=>{
 const failures=[
  'Groq rejected the API key. Verify GROQ_API_KEY in .env.',
  'The server cannot connect: EACCES. Changing the API key will not fix this network failure.',
  'Groq usage limit reached. HTTP 429',
  'Groq edit failed validation (SCHEMA). private-model-diagnostic',
  'The API service returned an unreadable response (HTTP 502).',
  'The connection to Groq timed out.'
 ];
 for(const failure of failures){const text=messageForDisplay(new Error(failure));assert.doesNotMatch(text,/Groq|API|EACCES|HTTP|SCHEMA|private-model-diagnostic/i);assert.ok(text.length>20);}
 assert.match(messageForDisplay(new Error(failures[1])),/temporarily unavailable/);
});

test('feasibility messages keep the requested design conflict instead of a generic error',()=>{
 const message='The requested Kitchen area does not fit with the current room positions.';
 assert.equal(messageForDisplay(new Error(message)),message);
});

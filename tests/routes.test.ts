import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeFromHash } from '../src/routes.ts';

test('the root opens the homepage while the workspace has an explicit refreshable route',()=>{
 for(const hash of ['', '#', '#/'])assert.equal(routeFromHash(hash),'home');
 for(const hash of ['#/workspace','#/workspace/','#/workspace?view=2d'])assert.equal(routeFromHash(hash),'workspace');
});
test('homepage section links remain on the homepage',()=>{
 for(const hash of ['#product','#designs','#how-it-works','#top','#home-content'])assert.equal(routeFromHash(hash),'home');
});
test('unknown routes do not accidentally mount the workspace',()=>{
 for(const hash of ['#/workspace-unknown','#/other','#workspace','#/workspaces'])assert.equal(routeFromHash(hash),'home');
});

import {test} from 'node:test';import assert from 'node:assert/strict';
import {analyseFrame,type FrameMember} from '../src/engineering/frame.ts';
const member:FrameMember={id:'beam',a:'A',b:'B',kind:'beam',E:30e6,G:12e6,A:.12,Iy:.0016,Iz:.0009,J:.0005,load:[0,0,0]};
const close=(a:number,b:number,t=1e-7)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),`${a} != ${b}`);
test('3D cantilever axial, biaxial bending and torsion match independent closed forms',()=>{
 const nodes=[{id:'A',x:0,y:0,z:0,fixed:true},{id:'B',x:4,y:0,z:0}];
 for(const [axis,force] of [[0,25],[1,12],[2,-18],[3,9]] as const){const f=Array(6).fill(0);f[axis]=force;const r=analyseFrame(nodes,[member],[{node:'B',forces:f}]),u=r.displacements[1].values;close(u[axis],axis===0?force*4/(member.E*member.A):axis===3?force*4/(member.G*member.J):force*4**3/(3*member.E*(axis===1?member.Iz:member.Iy)));close(r.reactions[0].forces[axis],-force);assert.ok(r.residual<1e-7);}
});
test('uniform gravity cantilever gives qL⁴/8EI, qL reaction and qL²/2 support moment',()=>{const q=10,L=3,r=analyseFrame([{id:'A',x:0,y:0,z:0,fixed:true},{id:'B',x:L,y:0,z:0}],[{...member,load:[0,0,-q]}]);close(r.displacements[1].values[2],-q*L**4/(8*member.E*member.Iy));close(r.reactions[0].forces[2],q*L);close(Math.abs(r.reactions[0].forces[4]),q*L**2/2);});
test('vertical-column global bending retains orientation invariance',()=>{const L=3,P=20,r=analyseFrame([{id:'A',x:2,y:3,z:0,fixed:true},{id:'B',x:2,y:3,z:L}],[member],[{node:'B',forces:[P,0,0,0,0,0]}]);close(r.displacements[1].values[0],P*L**3/(3*member.E*member.Iy));close(r.reactions[0].forces[0],-P);close(Math.abs(r.reactions[0].forces[4]),P*L);});
test('unrestrained and malformed frames fail instead of fabricated results',()=>{assert.throws(()=>analyseFrame([{id:'A',x:0,y:0,z:0},{id:'B',x:4,y:0,z:0}],[member]),/unstable/);assert.throws(()=>analyseFrame([{id:'A',x:0,y:0,z:0,fixed:true},{id:'B',x:0,y:0,z:0}],[member]),/Zero-length/);});

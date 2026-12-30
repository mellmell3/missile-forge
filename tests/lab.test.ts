import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airframe, spec, release, tick, mount, deploy, goals, joints, descendants, type Device } from '../src/bureau/lab.ts';

function fly(parts: Device[], off=Infinity, trim=0, chute=Infinity) {
  const d=airframe();
  for (const p of parts) d.mounts.push(mount(p,d.sections[1]!.id));
  const s=spec(d), f=release(s);
  f.pitch=trim;
  while(!f.done) {
    if(f.t>=off) f.drive=false;
    if(f.x>=chute && f.vy<0) deploy(f,s);
    tick(f,s,1/60);
  }
  return f;
}
test('each trial has a recoverable solution',()=>{
  const results=[
    fly(['float']), fly(['lens','cell','float','wing']), fly(['solar','float','sink'],38,1),
    fly(['wing','float'],0), fly(['solar','float','sink'],38,1),
    fly(['silk'],14,0,850), fly(['lens','cell','float','wing'])
  ];
  results.forEach((r,i)=>assert.ok(goals(r,i).every(([,ok])=>ok),JSON.stringify({i,r})));
  assert.equal(fly([]).safe,false);
  assert.ok(fly(['silk'],20,0,600).safe);
  assert.equal(fly(['silk'],20,0,600).canopy,'open');
  assert.equal(goals(fly(['silk'],20,0,600),5)[0]![1],false);
});
test('unsafe deployment tears a chute, drive heat triggers a cooldown',()=>{
  const d=airframe();
  d.mounts.push(mount('silk',d.sections[1]!.id));
  const s=spec(d), f=release(s);
  f.v=40;deploy(f,s);
  assert.equal(f.canopy,'torn');
  for(let i=0;i<600;i++)tick(f,s,1/60);
  assert.ok(f.cut);
  for(let i=0;i<300;i++)tick(f,s,1/60);
  assert.ok(!f.cut);
});
test('symmetry propagates through three levels of mounts',()=>{
  const d=airframe('twin');
  const wing=d.mounts[0]!;
  const fans=joints(d).filter(j=>j.m.kind==='fan');
  assert.equal(fans.length,2);
  assert.equal(fans[0]!.z,-fans[1]!.z);
  assert.equal(descendants(d,wing.id).size,4);
  wing.pair=false;
  assert.equal(joints(d).filter(j=>j.m.kind==='fan').length,1);
  assert.ok(spec(d).roll>0);
});

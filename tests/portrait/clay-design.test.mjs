import test from 'node:test'
import assert from 'node:assert/strict'
import {designValues,designGroups,effectiveDesign} from '../../src/app/clay-design.js'
import {copyV15,clayValues} from '../../src/app/clay-controls.js'

test('design values clamp both sides and reject invalid swatches and stale keys',()=>{
  const d=designValues({'eyeSize.L':4,'eyeSize.R':-.25,skin:'#ABC123',iris:'red',headWidth:NaN,texture:5,other:7})
  assert.equal(d['eyeSize.L'],1);assert.equal(d['eyeSize.R'],-.25)
  assert.equal(d.skin,'#abc123');assert.equal(d.iris,designValues().iris)
  assert.equal(d.headWidth,0);assert.equal(d.texture,2);assert.ok(!('other' in d))
  assert.equal(Object.keys(d).length,designGroups.flatMap(g=>g.controls).reduce((n,c)=>n+(c.paired?2:1),0))
  assert.deepEqual(designValues(d),d)
})
test('face recipes copy design separately from pose, legacy faces clear both',()=>{
  const source={clayFace:true,clayV15:true,clayDesign:{noseSize:.8},clayControls:{Smile:.6}},copy={}
  copyV15(copy,source);source.clayDesign.noseSize=0
  assert.equal(copy.clayDesign.noseSize,.8);assert.equal(copy.clayControls.Smile,.6)
  copy.clayControls=clayValues();assert.equal(copy.clayDesign.noseSize,.8)
  copyV15(copy,{});assert.deepEqual(copy,{})
})
test('old recipes survive age and presentation edits without baking offsets',()=>{
  const legacy={clayFace:true,clayV15:true,clayDesign:{'eyeSize.L':.21,noseWidth:.45,skin:'#b56242'}}
  const state={clayFace:legacy.clayFace},restored={}
  copyV15(state,legacy)
  const raw=state.clayDesign
  assert.deepEqual(effectiveDesign(raw),{...raw,sag:0})
  assert.equal(raw.hairStyle,'none');assert.equal(raw.age,30);assert.equal(raw.presentation,-1)
  Object.assign(raw,{age:78,presentation:1,hairStyle:'part',detailGlasses:'round',beardStyle:'full'})
  const elder=effectiveDesign(raw)
  assert.ok(elder.wrinkles>0&&elder.headJaw>0&&elder['eyeSize.L']<.21)
  assert.ok(effectiveDesign({...raw,age:7})['eyeSize.L']>.21)
  copyV15(restored,JSON.parse(JSON.stringify(state)))
  assert.deepEqual(restored.clayDesign,raw)
  assert.equal(restored.clayDesign['eyeSize.L'],.21)
  assert.equal(effectiveDesign({...restored.clayDesign,age:30,presentation:-1}).noseWidth,.45)
})
test('identity bounds and style validation',()=>{
  const d=designValues({age:120,presentation:-3,hairStyle:'unknown',detailGlasses:'square',moustacheStyle:1})
  assert.equal(d.age,90);assert.equal(d.presentation,-1);assert.equal(d.detailGlasses,'square')
  assert.equal(d.hairStyle,'none');assert.equal(d.moustacheStyle,'none')
  assert.equal(designValues({age:-4}).age,5)
  assert.equal(designValues({age:23.75}).age,24)
  assert.equal(effectiveDesign({age:90,wrinkles:-1}).wrinkles,0)
})

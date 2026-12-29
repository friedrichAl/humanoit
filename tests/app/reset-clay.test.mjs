import test from 'node:test'
import assert from 'node:assert/strict'
import {restoreTab,resetPoint} from '../../src/app/reset.js'
import {designValues} from '../../src/app/clay-design.js'

const current=()=>({head:{human:42,expression:{lookX:-.4,lookY:.2,smile:.7}},attachments:{mapFaceColor:'kept'},look:{clayFace:true,clayV15:true,
  skin:'#112233',skinEye:77,faceMap:'kept',clayControls:{'Blink.L':1,'Squint.R':.6,Jaw:.4},
  clayDesign:designValues({irisSplit:1,'irisColor.L':'#0099ff','eyeUpper.R':.8,eyeGloss:.5,skin:'#aa2200'})}})
const old={look:{skin:'#abcdef',skinEye:1,faceMap:'old'},attachments:{}}

test('Motion reset uses old defaults without changing identity, expression or undo snapshot',()=>{
  const before=current(),point=resetPoint(old).state
  const s=restoreTab(structuredClone(before),point,'Eyes','Motion')
  assert.deepEqual(s.head.expression,{lookX:0,lookY:0,smile:.7})
  assert.equal(s.look.clayControls['Blink.L'],0)
  assert.equal(s.look.clayControls['Squint.R'],0)
  assert.equal(s.look.clayControls.Jaw,.4)
  assert.equal(s.look.clayDesign.irisSplit,1)
  assert.deepEqual(before,current());assert.deepEqual(point,old);assert.equal(s.head.human,42)
})

test('Shape and preset resets restore different eye fields',()=>{
  const s=restoreTab(current(),old,'Eyes','Presets')
  assert.equal(s.look.clayDesign.irisSplit,0);assert.equal(s.look.clayDesign.eyeGloss,0)
  assert.equal(s.look.clayDesign['eyeUpper.R'],.8)
  restoreTab(s,old,'Eyes','Shape')
  assert.equal(s.look.clayDesign['eyeUpper.R'],0);assert.equal(s.head.expression.lookX,-.4)
})

test('Skin reset restores shared body and Clay but not Human face settings',()=>{
  const s=restoreTab(current(),old,'Style','Skin')
  assert.equal(s.look.skin,old.look.skin);assert.equal(s.look.clayDesign.skin,designValues().skin)
  assert.equal(s.look.skinEye,77);assert.equal(s.look.faceMap,'kept');assert.equal(s.look.clayV15,true)
})

test('old saves reset makeup, linked skin and groom independently',()=>{
  const s=current(),d=s.look.clayDesign
  Object.assign(d,{skinSource:'body',lipTint:'#778899',lipStrength:.5,cheekStrength:1,lidStrength:.7,
    hairCrown:.4,'browDepth.L':.3,lashDensity:-.4})
  restoreTab(s,old,'Style','Makeup')
  assert.equal(d.lipTint,designValues().lipTint)
  assert.equal(d.lipStrength+d.cheekStrength+d.lidStrength,0)
  assert.equal(d.skinSource,'body');assert.equal(d.skin,'#aa2200');assert.equal(s.look.skin,'#112233')
  restoreTab(s,old,'Hair','Brows & lashes')
  assert.equal(d['browDepth.L'],0);assert.equal(d.lashDensity,0);assert.equal(d.hairCrown,.4)
  restoreTab(s,old,'Hair','Hairstyle');assert.equal(d.hairCrown,0)
  restoreTab(s,old,'Style','Skin');assert.equal(d.skinSource,'custom')
})

import {applyClayDesign,applyClayPreset,clayPreset} from '../../src/app/clay-presets.js'
test('legacy gaze migrates once and presets retain expression and raw non-gaze edits',()=>{
  const s=current()
  s.head.rawExpression={eyeLookUpL:.2,other:.8}
  applyClayDesign(s,{gazeX:-.3,gazeY:.6,gazeCamera:1})
  assert.deepEqual(s.head.expression,{lookX:.3,lookY:.6,smile:.7})
  assert.deepEqual(s.head.rawExpression,{other:.8})
  assert.equal(s.look.clayDesign.gazeX,undefined)
  s.head.expression.lookX=.9
  const saved=JSON.parse(JSON.stringify(s))
  applyClayDesign(saved,saved.look.clayDesign)
  assert.deepEqual(saved,s)
  const target=current()
  target.head.expression.smile=.1
  applyClayPreset(target,clayPreset(saved))
  assert.deepEqual(target.head.expression,{lookX:.9,lookY:.6,smile:.1})
  assert.equal(target.look.clayDesign.gazeCamera,1)
})

test('parked legacy dental and gaze edits survive Human save until first Clay activation',()=>{
  const s=current()
  s.look.clayFace=false;delete s.look.clayV15
  s.head.teeth={length:.3}
  applyClayDesign(s,{toothLength:.5,smileWidth:.25,gazeX:.8})
  assert.equal(s.head.teeth.length,.3)
  assert.equal(s.head.expression.lookX,-.4)
  const saved=JSON.parse(JSON.stringify(s))
  saved.look.clayFace=saved.look.clayV15=true
  applyClayDesign(saved,saved.look.clayDesign)
  assert.equal(saved.head.teeth.length,.5)
  assert.equal(saved.head.smileStyle.width,.25)
  assert.equal(saved.head.expression.lookX,-.8)
  saved.head.teeth.length=.1
  applyClayDesign(saved,saved.look.clayDesign)
  assert.equal(saved.head.teeth.length,.1)
})

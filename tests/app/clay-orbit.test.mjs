import test from 'node:test'
import assert from 'node:assert/strict'
import {checkedPair,defaultEyes} from '../../src/portrait/creator-eyes.js'
import {designValues} from '../../src/app/clay-design.js'
import {applyClayDesign,applyClayPreset,clayPreset} from '../../src/app/clay-presets.js'
import {editOrbit,orbitValues} from '../../src/app/clay-orbit.js'
import {restoreTab} from '../../src/app/reset.js'

const state=()=>({head:{values:{noseWidth:4},expression:{blinkL:1}},look:{clayFace:true,clayV15:true,creatorEyes:structuredClone(defaultEyes),clayDesign:designValues()}})
const read=s=>({...s.look.clayDesign,...orbitValues(s.look,s.head.values)})
const legacy={'browThickness.L':.6,'browThickness.R':-.4,'eyeSpacing.R':.4,'eyeSpacing.L':-.6,'eyeAperture.R':1,
  'irisSize.L':-.4,'irisSize.R':.6,irisSplit:1,'irisColor.L':'#aa281f','irisColor.R':'#3366ab',eyeGloss:.5,sclera:'#fdf8eb',browColor:'#412f26'}

test('legacy offsets stay parked in Human and migrate only once',()=>{
  const s=state(),eyes=structuredClone(s.look.creatorEyes)
  s.look.clayFace=false
  applyClayDesign(s,legacy)
  assert.deepEqual(s.look.creatorEyes,eyes)
  assert.deepEqual(s.head.values,{noseWidth:4})
  s.look.clayFace=true
  applyClayDesign(s,s.look.clayDesign)
  const resolved=read(s)
  for(const [id,value] of Object.entries(legacy))assert.equal(resolved[id],value,id)
  assert.equal(s.head.values.eyeOpen,50)
  assert.equal(s.look.eyeWetness,81)
  assert.equal(s.look.browColor,legacy.browColor)
  assert.deepEqual(checkedPair(s.look.creatorEyes),s.look.creatorEyes)
  s.head.values.eyeSpace=10
  s.look.browColor='#ffcc00'
  applyClayDesign(s,s.look.clayDesign)
  assert.equal(read(s)['eyeSpacing.L'],-.4)
  assert.equal(read(s).browColor,'#ffcc00')
})
test('a one-eye edit leaves the opposite native eye intact',()=>{
  const s=state()
  s.look.creatorEyes.EyeRight.Cornea.Size=.183
  const right=structuredClone(s.look.creatorEyes.EyeRight)
  editOrbit(s,{'irisSize.L':1})
  assert.deepEqual(s.look.creatorEyes.EyeRight,right)
  assert.equal(s.look.creatorEyes.EyeLeft.Cornea.Size,.185)
  assert.equal(read(s)['irisSize.R'],0)
  editOrbit(s,{'browHeight.L':.7})
  editOrbit(s,{'browHeight.R':-.3})
  assert.equal(s.head.values.browHeight,20)
  assert.equal(read(s)['browHeight.L'],.7)
  assert.equal(read(s)['browHeight.R'],-.3)
})
test('presets restore resolved values without baking asymmetry or changing expressions',()=>{
  const s=state(),dest=state()
  applyClayDesign(s,legacy)
  const preset=JSON.parse(JSON.stringify(clayPreset(s)))
  applyClayPreset(dest,preset)
  for(const [k,v] of Object.entries(legacy))assert.equal(read(dest)[k],v,k)
  assert.deepEqual(dest.head.expression,{blinkL:1,lookX:0,lookY:0})
  const before=structuredClone(dest)
  assert.throws(()=>applyClayPreset(dest,{design:{'eyeHeight.L':1},gaze:{lookY:2}}))
  assert.deepEqual(dest,before)
})
test('iris, optics, shape and brow checkpoints restore only their own settings',()=>{
  const s=state(),base=state()
  applyClayDesign(base,legacy)
  s.look.creatorEyes.EyeRight.Pupil.Feather=.8
  restoreTab(s,base,'Eyes','Iris')
  assert.equal(read(s)['irisColor.R'],legacy['irisColor.R'])
  assert.equal(read(s)['irisSize.L'],-.4)
  assert.equal(read(s).eyeGloss,0)
  restoreTab(s,base,'Eyes','Optics')
  assert.equal(read(s).eyeGloss,.5)
  assert.equal(read(s).sclera,legacy.sclera)
  restoreTab(s,base,'Eyes','Shape')
  assert.equal(read(s)['eyeAperture.R'],1)
  assert.equal(read(s)['browThickness.L'],0)
  restoreTab(s,base,'Hair','Brows & lashes')
  assert.equal(read(s)['browThickness.L'],.6)
  assert.equal(s.look.creatorEyes.EyeRight.Pupil.Feather,.8)
})

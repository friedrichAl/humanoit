import test from 'node:test'
import assert from 'node:assert/strict'
import {applyClayDesign,clayPreset,applyClayPreset} from '../../src/app/clay-presets.js'
import {editMouth,mouthValues} from '../../src/app/clay-mouth.js'
import {clayPose,setClayPose,setNativePose} from '../../src/app/clay-expression.js'
import {clayDentalLook} from '../../src/app/clay-controls.js'
import {mixPoses} from '../../src/app/clay-pose-values.js'
import {restoreTab} from '../../src/app/reset.js'
import {expressionMap} from '../../src/head/rig.js'

const state=()=>({head:{values:{noseWidth:7},expression:{lookX:.4},teeth:{jawOpen:.7}},look:{clayFace:true,clayV15:true,lipColor:'#331212'}})
const legacy={mouthWidth:.3,mouthHeight:.4,mouthY:-.2,mouthLip:.5,mouthCurve:.25,lipTint:'#af2855',lipStrength:.65}
test('parked legacy lips load, migrate, edit and reload without conflating height, vertical placement or expression',()=>{
  const s=state()
  s.look.clayFace=false
  applyClayDesign(s,legacy)
  assert.equal(s.look.lipColor,'#331212')
  assert.deepEqual(s.head.values,{noseWidth:7})
  s.look.clayFace=true
  applyClayDesign(s,s.look.clayDesign)
  assert.deepEqual(s.head.values,{noseWidth:7,mouthWidth:30,mouthHeight:-20,upperLip:50,lowerLip:50,cornerLift:25})
  assert.equal(s.look.lipColor,legacy.lipTint)
  assert.equal(s.look.lipTint,65)
  editMouth(s,'mouthUpper',-.35)
  editMouth(s,'lipStrength',.42)
  const saved=JSON.parse(JSON.stringify(s))
  applyClayDesign(saved,saved.look.clayDesign)
  assert.equal(saved.head.values.upperLip,-35)
  assert.equal(saved.head.values.lowerLip,50)
  assert.equal(saved.look.clayDesign.mouthHeight,.4)
  assert.equal(saved.look.lipTint,42)
  assert.deepEqual(saved.head.expression,{lookX:.4})
})
test('local designs and scoped resets keep expression, dental inspection and unrelated material controls',()=>{
  const s=state(),base=state()
  applyClayDesign(base,{...legacy,lipGloss:.8,lipLowerMix:.45,lipLowerColor:'#e67777',mouthDepth:.3})
  applyClayDesign(s,{})
  setClayPose(s,.65,'upperLip')
  restoreTab(s,base,'Style','Makeup')
  assert.equal(s.look.lipGloss,80)
  assert.equal(s.look.lipLowerMix,45)
  assert.equal(s.head.values.upperLip,undefined)
  restoreTab(s,base,'Face','Shape')
  assert.equal(s.head.values.upperLip,50)
  const dest=state()
  applyClayPreset(dest,JSON.parse(JSON.stringify(clayPreset(s))))
  assert.deepEqual(mouthValues(dest.look,dest.head.values),mouthValues(base.look,base.head.values))
  assert.equal(dest.head.teeth.jawOpen,.7)
  assert.equal(s.head.expression.upperLip,.65)
  assert.equal(clayDentalLook(s.look,'inspect').clayOverlay.upperLip,0)
})
test('native articulation supports raw overrides, edits, authored presets and saved pose mixes',()=>{
  const s=state()
  setNativePose(s,'laugh')
  assert.equal(clayPose(s.head).upperLip,.41)
  s.head.rawExpression={'CTRL_expressions.mouthUpperLipRaiseL':.9,eyeLookRightL:.7,jawRight:.6}
  assert.equal(clayPose(s.head).jawShift,-.6)
  assert.equal(clayPose(s.head).upperLip,.655)
  setClayPose(s,.5,'upperLip')
  assert.deepEqual(s.head.rawExpression,{eyeLookRightL:.7,jawRight:.6})
  const target={JawOpen:.7,lipContact:.5,upperLip:.4,lowerLip:.6,jawShift:-1,jawFwd:.8,puff:.4,stretch:.3,purse:.8,funnel:.4}
  const mix=mixPoses({Smile:.3},target,.5)
  setClayPose(s,mix)
  assert.deepEqual(clayPose(s.head),mix)
  assert.equal(s.head.expression.jawShift,-.5)
  assert.equal(s.head.expression.purse,.4)
  assert.equal(s.head.expression.lookX,.4)
  const raw=['jawRight','jawLeft','mouthLipsPurseUL','mouthLipsPurseUR','mouthStretchL','mouthStretchR']
  const sample=expressionMap({raw})(s.head)
  assert.equal(sample[0],.5)
  assert.equal(sample[2],Math.fround(.4))
  assert.equal(sample[5],Math.fround(.15))
  setClayPose(s,{})
  assert.deepEqual(s.head.expression,{lookX:.4})
})

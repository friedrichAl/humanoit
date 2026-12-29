import test from 'node:test'
import assert from 'node:assert/strict'
import {clayPose,setClayPose,migrateClayPose,setNativePose} from '../../src/app/clay-expression.js'
import {clayValues,clayDentalLook} from '../../src/app/clay-controls.js'
import {expressions,mixPoses} from '../../src/app/clay-pose-values.js'
import {expressionMap} from '../../src/head/rig.js'
import {restoreTab} from '../../src/app/reset.js'

const state=()=>({look:{clayFace:true,clayV15:true},head:{expression:{lookX:-.3,purse:.2},rawExpression:{eyeLookUpL:.4}}})
test('all legacy poses and blends round-trip through native state without losing gaze',()=>{
  for(const pose of [...Object.values(expressions),mixPoses(expressions.Smirk,expressions.Wink,.42)]){
    const s=state()
    s.look.clayControls=pose
    s.look.clayFace=false
    const parked=structuredClone(s)
    migrateClayPose(s)
    assert.deepEqual(s,parked)
    s.look.clayFace=true
    migrateClayPose(s)
    assert.ok(!('clayControls' in s.look))
    assert.deepEqual(clayPose(JSON.parse(JSON.stringify(s.head))),clayValues({...pose,purse:.2}))
    assert.equal(s.head.expression.lookX,-.3)
    assert.equal(s.head.expression.purse,.2)
    assert.equal(s.head.rawExpression.eyeLookUpL,.4)
    setClayPose(s,.27,'Blink.R')
    migrateClayPose(s)
    assert.equal(s.head.expression.blinkR,.27)
  }
})
test('native presets, sided edits, bilateral sliders and raw overrides',()=>{
  const s=state()
  setNativePose(s,'laugh')
  assert.equal(s.head.expression.upperLip,.41)
  assert.equal(s.head.expression.lookX,-.3)
  assert.equal(clayPose(s.head)['Squint.L'],.53)
  s.head.rawExpression['CTRL_expressions.eyeSquintInnerL']=.9
  setClayPose(s,.1,'Squint.R')
  assert.equal(s.head.expression.squintL,.9)
  assert.equal(s.head.expression.squintR,.1)
  setClayPose(s,.7,'squint')
  assert.equal(clayPose(s.head)['Squint.L'],.7)
  assert.equal(clayPose(s.head)['Squint.R'],.7)
  s.head.expression='blink'
  setClayPose(s,0,'Blink.L')
  assert.deepEqual(s.head.expression,{blinkR:1})
})
test('native signed actions drive opposing rig channels independently',()=>{
  const raw=['mouthCornerPullL','mouthCornerDepressR','browRaiseOuterL','browDownR','eyeSquintInnerL','eyeSquintInnerR']
  const result=expressionMap({raw})({expression:{cornerL:.5,cornerR:-.25,browTiltL:1,browLiftR:-.5,squintL:.75}})
  assert.deepEqual([...result.slice(0,6)],[.5,.25,1,.5,.75,0])
})
test('motion samples and dental overlays leave the saved pose untouched',()=>{
  const s=state()
  setClayPose(s,expressions.Smirk)
  const before=structuredClone(s)
  const p=clayPose({...s.head,layout:{rawNames:['eyeBlinkL','mouthCornerPullL']},baseRaw:[0,.96],raw:[1,.96]})
  assert.equal(p['Blink.L'],1)
  assert.equal(p['Corner.L'],.96)
  assert.equal({...p,...clayDentalLook(s.look,'laugh').clayOverlay}['Corner.L'],0)
  assert.deepEqual(s,before)
})
test('motion reset restores just eyes; expression reset restores the checkpoint',()=>{
  const s=state(),base=state()
  base.head.expression={blinkL:.3,squint:.4,smile:.7,lookY:.2}
  setClayPose(s,expressions.Smirk)
  restoreTab(s,base,'Eyes','Motion')
  assert.equal(s.head.expression.cornerL,.96)
  assert.equal(s.head.expression.squint,.4)
  assert.equal(s.head.expression.lookY,.2)
  restoreTab(s,base,'Face','Expression')
  assert.deepEqual(clayPose(s.head),clayPose(base.head))
  assert.equal(s.head.expression.purse,undefined)
})

test('native widening and cheek lift survive unrelated edits, raw overrides and reset',()=>{
  const s=state(),base=state()
  setNativePose(s,'surprise')
  setClayPose(s,.4,'cheekRaise');setClayPose(s,.7,'JawOpen')
  const saved=clayPose(JSON.parse(JSON.stringify(s.head)))
  assert.equal(saved.widen,.58);assert.equal(saved.cheekRaise,.4)
  Object.assign(s.head.rawExpression,{eyeWidenL:1,eyeWidenR:0,eyeCheekRaiseL:.8,eyeCheekRaiseR:.7})
  assert.equal(clayPose(s.head).widen,.5);assert.equal(clayPose(s.head).cheekRaise,.75)
  restoreTab(s,base,'Face','Expression');assert.deepEqual(clayPose(s.head),clayPose(base.head))
})

test('older sculpt poses do not clear native cheek raise or articulation',()=>{
  const s=state();s.head.expression.cheekRaise=.55;s.look.clayControls={Smile:.8}
  migrateClayPose(s)
  assert.deepEqual(clayPose(s.head),clayValues({Smile:.8,cheekRaise:.55,purse:.2}))
})

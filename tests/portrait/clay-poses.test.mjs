import test from 'node:test'
import assert from 'node:assert/strict'
import {clayValues,clayDentalLook,copyV15} from '../../src/app/clay-controls.js'
import {expressions,mixPoses,poseAmount} from '../../src/app/clay-pose-values.js'

test('pose blending is absolute, bounded and reversible across all channels',()=>{
  const a=expressions.Smirk,b=expressions.Wink
  const p=mixPoses(a,b,.5)
  assert.equal(p['Corner.L'],.48);assert.equal(p['Blink.R'],.5)
  assert.equal(poseAmount(a,b,p),.5)
  assert.equal(poseAmount(a,b,{...p,JawOpen:.22}),null)
  assert.deepEqual(mixPoses(a,b,-1),clayValues(a))
  assert.deepEqual(mixPoses(a,b,2),clayValues(b))
  assert.equal(clayValues({Smile:.8})['Corner.R'],0)
  assert.equal(clayValues({'Corner.R':-9})['Corner.R'],-1)
  assert.equal(clayValues({'Corner.L':NaN})['Corner.L'],0)
})
test('face transfer keeps corners and dental smile only temporarily overrides them',()=>{
  const look={clayFace:true,clayV15:true,clayControls:expressions.Smirk},copy={}
  copyV15(copy,look)
  assert.deepEqual(copy.clayControls,clayValues(expressions.Smirk))
  assert.equal(clayDentalLook(look,'smile').clayControls['Corner.L'],0)
  assert.equal(clayDentalLook(look,'inspect').clayControls['Corner.L'],.96)
  assert.equal(look.clayControls['Corner.L'],.96)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {bindEyes} from '../../src/portrait/clay-eyes.js'
import {designValues} from '../../src/app/clay-design.js'

test('original eyes bypass paint, split edits stay local and tracking overrides manual gaze only while enabled',()=>{
  const previous=()=>{},u={}
  const skull={onBeforeRender:previous,worldToLocal:p=>p,geometry:{attributes:{position:{count:0}},setAttribute(){}}}
  const eyes=bindEyes(skull,u)
  eyes.update(designValues())
  assert.equal(u.clayEdit.value.x+u.clayEdit.value.y,0)
  eyes.update(designValues({'irisSize.L':.5}))
  assert.equal(u.clayEdit.value.x,1);assert.equal(u.clayEdit.value.y,0)
  const manual={lookX:.2,lookY:.3}
  eyes.update(designValues({gazeCamera:1}),manual)
  const render=(x,y)=>skull.onBeforeRender(null,null,{getWorldPosition:p=>p.set(x,y,2)})
  render(1,1);assert.ok(u.clayGaze.value.x>0&&u.clayGaze.value.y>0)
  render(-1,0);assert.ok(u.clayGaze.value.x<0&&u.clayGaze.value.y<0)
  eyes.update(designValues(),manual);render(1,1)
  assert.equal(u.clayGaze.value.x,-.2);assert.equal(u.clayGaze.value.y,.3)
  eyes.dispose();assert.equal(skull.onBeforeRender,previous)
})

test('diagonal gaze stays within a single axis travel and small glances blend from rest',()=>{
  const u={},skull={geometry:{attributes:{position:{count:0}},setAttribute(){}}}
  const eyes=bindEyes(skull,u),d=designValues()
  eyes.update(d,{lookX:1,lookY:-1})
  assert.ok(Math.abs(u.clayGaze.value.length()-1)<1e-6)
  assert.equal(u.clayGaze.value.x,u.clayGaze.value.y)
  assert.equal(u.clayTravel.value,1)
  eyes.update(d,{lookY:.04})
  assert.ok(u.clayTravel.value>0&&u.clayTravel.value<1)
  eyes.update(d)
  assert.equal(u.clayTravel.value,0)
  eyes.dispose()
})

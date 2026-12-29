import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {toothGroups} from '../../src/app/clay-tooth-fields.js'
import {teethControls} from '../../src/head/catalog.js'
import {crownControls} from '../../src/head/dental-identity.js'
import {dentalDefaults} from '../../src/portrait/head-properties.js'
import {bindTeeth} from '../../src/portrait/clay-teeth.js'

function fixture(t){
  const root=new T.Group(),skull=new T.Mesh()
  skull.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3),3))
  root.add(skull)
  const rig=bindTeeth(skull)
  t.after(()=>rig.dispose())
  const design=Object.fromEntries(toothGroups.flatMap(g=>g.controls.map(c=>[c.id,c.default])))
  const mesh=root.getObjectByName('Clay teeth'),gums=root.getObjectByName('Clay gums')
  function draw(dental={},patch={},JawOpen=1,pose={}){
    rig.update({...design,...patch},{JawOpen,...pose},undefined,dental)
    return mesh.geometry.attributes.position.array.slice()
  }
  return {draw,mesh,gums}
}

test('native tooth controls deform Clay at fixed pose, including seeded and numbered variations',t=>{
  const {draw}=fixture(t),base=draw()
  for(const {id,min,max} of [...teethControls,...crownControls]){
    const settings=id==='seed'?{irregularity:1}:{}
    const before=draw({teeth:settings})
    for(const v of [max,min].filter(Boolean)){
      const edited=draw({teeth:{...settings,[id]:v}})
      assert.ok(edited.every(Number.isFinite),id)
      assert.notDeepEqual(edited,before,id)
    }
  }
  const profiles=Array.from({length:8},(_,i)=>draw({teeth:{variation:(i+1)/8}}))
  for(const [i,profile] of profiles.entries()){
    assert.deepEqual(profile,draw({teeth:{variation:1,variant:i+1}}))
    for(const other of profiles.slice(i+1))assert.notDeepEqual(profile,other)
  }
  assert.deepEqual(draw(),base)
})

test('native smile balance moves only lower teeth and exposure respects visibility',t=>{
  const {draw,mesh,gums}=fixture(t),base=draw(),split=base.length/2
  const raised=draw({smileStyle:{balance:1}})
  assert.deepEqual(raised.slice(0,split),base.slice(0,split))
  assert.ok(raised[split+1]>base[split+1])
  const smile={smileStyle:{gumExposure:1}}
  draw(smile);assert.ok(gums.visible)
  const y=gums.geometry.attributes.position.getY(0)
  draw({...smile,teeth:{recession:1}});assert.ok(gums.geometry.attributes.position.getY(0)>y)
  for(const [patch,jaw] of [[{},0],[{teeth:0},1],[{toothStyle:'none'},1]]){
    draw(smile,patch,jaw);assert.ok(!gums.visible&&!mesh.visible)
    draw(smile);assert.ok(gums.visible&&mesh.visible)
  }
  assert.deepEqual(draw(),base);assert.ok(!gums.visible)
})

test('native material edits tint enamel, gum and plaque without rebuilding crowns',t=>{
  const {draw,mesh,gums}=fixture(t)
  const paint=material=>{
    draw({material,smileStyle:{gumExposure:1}})
    return mesh.geometry.attributes.color.array.slice()
  }
  const original=paint(),version=mesh.geometry.attributes.position.version
  assert.equal(new T.Color().fromArray(original).getHex(),0xfff2d9)
  assert.equal(gums.material.color.getHex(),0xbf6461)
  assert.deepEqual(paint(dentalDefaults),original)
  const tinted=paint({TeethColor:[.25,.5,.75,1],GumColor:[.5,.25,0,1]})
  assert.ok(Math.abs(tinted[1]-.5)<1e-6)
  assert.deepEqual(gums.material.color.toArray(),[.5,.25,0])
  for(const sign of [-1,1]){
    assert.notDeepEqual(paint({Whiteness:sign,GumTone:sign}),original)
    assert.notEqual(gums.material.color.getHex(),0xbf6461)
  }
  const material={PlaqueColor:[.1,.2,.3,1]}
  assert.deepEqual(paint(material),original)
  material.PlaqueAmount=1
  const stained=paint(material)
  assert.notDeepEqual(stained,original)
  assert.equal(stained[0],original[0]) // cutting edge stays clean
  assert.deepEqual(paint(),original)
  assert.equal(mesh.geometry.attributes.position.version,version)
})

test('rounding and lip contact recess crowns and gum margin without accumulating offsets',t=>{
  const {draw,gums}=fixture(t),native={smileStyle:{gumExposure:.75}}
  const rest=draw(native),margin=gums.geometry.attributes.position.array.slice()
  for(const pose of [{funnel:1},{lipContact:1},{purse:1}]){
    const moved=draw(native,{},1,pose)
    assert.ok(moved[2]<rest[2]);assert.ok(gums.geometry.attributes.position.array[2]<margin[2])
    assert.deepEqual(draw(native),rest)
    assert.deepEqual(gums.geometry.attributes.position.array,margin)
  }
})

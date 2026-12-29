import test from 'node:test'
import assert from 'node:assert/strict'
import {lashSettings} from '../../src/portrait/head-properties.js'
import {restoreTab} from '../../src/app/reset.js'
import {applyClayDesign,applyClayPreset,clayPreset} from '../../src/app/clay-presets.js'

const project=(clayDesign,clayFace=true)=>{
  const s={head:{lashes:'ShortFine'},look:{clayFace,clayV15:clayFace,creatorLashes:lashSettings({Curl:.17})}}
  applyClayDesign(s,clayDesign)
  return s
}
const legacy={lashStyle:'dramatic',detailLashes:.4,lashDensity:.6,lashCoverage:-.1,lashUpper:.7,lashThickness:.9,
  lashColor:'#ff0000',lashMelanin:.23,lashSweep:.12,lashCurl:.88}

test('old active Clay projects migrate their lashes once across save and reload',()=>{
  const s=project(legacy),d=s.look.clayDesign,m=s.look.creatorLashes
  assert.equal(s.head.lashes,'LongThickCurl')
  assert.deepEqual(m.DyeColor,[1,0,0,1]);assert.equal(m.Melanin,.23)
  assert.deepEqual([m.Curl,m.FibreWidth,m.Fan,m.UpperLength],[.88,.9,.12,.7])
  assert.deepEqual([d.detailLashes,d.lashDensity,d.lashCoverage],[.4,.6,-.1])
  assert.deepEqual(Object.keys(d).filter(k=>k.startsWith('lash')).sort(),['lashCoverage','lashDensity'])
  m.Curl=.22;s.head.lashes='ShortSparse';d.detailLashes=0
  const saved=JSON.parse(JSON.stringify(s))
  applyClayDesign(saved,saved.look.clayDesign)
  assert.equal(saved.look.creatorLashes.Curl,.22);assert.equal(saved.head.lashes,'ShortSparse')
  assert.equal(saved.look.clayDesign.detailLashes,0)
})

test('old disabled Clay lashes stay off but do not mute future shapes; parked designs leave Human alone',()=>{
  const s=project({...legacy,detailLashes:0})
  assert.equal(s.head.lashes,'none');assert.equal(s.look.clayDesign.detailLashes,1)
  assert.equal(s.look.creatorLashes.Curl,.17)
  for(const other of [project(legacy,false),project({})]){
    assert.equal(other.head.lashes,'ShortFine');assert.equal(other.look.creatorLashes.Curl,.17)
  }
})

test('local presets and both lash resets restore native and Clay settings without aliasing',()=>{
  const point=project(legacy),preset=clayPreset(point)
  const s=project({})
  applyClayPreset(s,{design:legacy});assert.deepEqual(clayPreset(s),preset)
  applyClayPreset(s,preset);assert.deepEqual(clayPreset(s),preset)
  for(const [tab,sub] of [['Face','Features'],['Hair','Brows & lashes']]){
    s.head.lashes='none';s.look.creatorLashes.Curl=.4;s.look.clayDesign.lashCoverage=1
    restoreTab(s,point,tab,sub)
    assert.deepEqual(clayPreset(s),preset);assert.equal(s.look.creatorLashes.Curl,.88)
    assert.notEqual(s.look.creatorLashes,point.look.creatorLashes)
  }
})

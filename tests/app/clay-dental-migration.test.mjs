import test from 'node:test'
import assert from 'node:assert/strict'
import {applyClayDesign,applyClayPreset,clayPreset} from '../../src/app/clay-presets.js'
import {restoreTab} from '../../src/app/reset.js'
import {dentalSettings,lashSettings} from '../../src/portrait/head-properties.js'

const project=()=>({head:{teeth:{jawOpen:.3,seed:16,length:-.2},lashes:'none'},
  look:{clayFace:true,clayV15:true,creatorDental:dentalSettings({Whiteness:.4})}})
const legacy={toothStyle:'buck',teeth:.4,toothU2Z:-.1,toothLength:.2,toothSpacing:-.5,toothBite:.6,
  toothCanine:.35,toothWear:-.9,upperShift:-.1,lowerShift:.2,toothColor:'#ff0000',gumColor:'#00ff00',
  gumExposure:.5,lowerShow:-.3,smileLift:.8,smileWidth:-.1,smileCheek:.4,smileThin:.7,smileAsymmetry:-.2}

test('active Clay projects migrate once, keeping only stylized tooth controls',()=>{
  const s=project()
  applyClayDesign(s,legacy)
  assert.deepEqual(s.head.teeth,{jawOpen:.3,seed:16,length:.2,spacing:-.5,overjet:.6,canine:.35,wear:0,upperShift:-.1,lowerShift:.2})
  assert.deepEqual(s.head.smileStyle,{gumExposure:.5,balance:-.3,curve:.8,width:-.1,cheeks:.4,thinning:.7,asymmetry:-.2})
  assert.deepEqual(s.look.creatorDental,dentalSettings({Whiteness:.4,TeethColor:[1,0,0,1],GumColor:[0,1,0,1]}))
  assert.deepEqual(Object.keys(legacy).filter(k=>k in s.look.clayDesign),['toothStyle','teeth','toothU2Z'])
  s.head.teeth.length=.75;s.head.smileStyle.width=.65;s.look.creatorDental.TeethColor[0]=.1
  const saved=JSON.parse(JSON.stringify(s))
  applyClayDesign(saved,saved.look.clayDesign)
  assert.deepEqual(saved,s)
})

test('parked designs and old default fields do not erase Human settings',()=>{
  for(const active of [false,true]){
    const s=project()
    s.look.clayFace=active;s.look.creatorDental.TeethColor[1]=.5
    const saved=structuredClone(s)
    applyClayDesign(s,active?{toothLength:0,toothColor:'#fff2d9',gumColor:'#bf6461'}:legacy)
    assert.deepEqual(s.head,saved.head);assert.deepEqual(s.look.creatorDental,saved.look.creatorDental)
  }
})

test('design-only and lash-era presets restore dental edits including explicit zeroes',()=>{
  for(const extra of [{},{lashes:'ShortFine',creatorLashes:lashSettings({Curl:.3})}]){
    const s=project()
    applyClayPreset(s,{design:{...legacy,toothLength:0},...extra})
    assert.equal(s.head.lashes,extra.lashes??'none')
    assert.equal(s.head.teeth.length,0);assert.equal(s.head.smileStyle.balance,-.3)
    assert.deepEqual(s.look.creatorDental.GumColor,[0,1,0,1])
  }
})

test('native presets round-trip without inspection pose; invalid presets are atomic',()=>{
  const base=project(),s=project()
  applyClayDesign(base,legacy)
  Object.assign(base.head.teeth,{variant:4,variation:.2,irregularity:.7})
  const preset=clayPreset(base)
  assert.equal(preset.teeth.jawOpen,undefined)
  s.head.teeth.jawOpen=.9
  applyClayPreset(s,preset)
  assert.equal(s.head.teeth.jawOpen,.9);assert.deepEqual(clayPreset(s),preset)
  s.head.smileStyle.width=.4;s.look.creatorDental.GumColor[0]=.7
  assert.deepEqual(clayPreset(base),preset)
  const before=structuredClone(s)
  assert.throws(()=>applyClayPreset(s,{...preset,teeth:{seed:.5}}),/dental/)
  assert.deepEqual(s,before)
})

test('Face Features alone restores both native and stylized dental edits by value',()=>{
  const base=project(),s=project()
  applyClayDesign(base,legacy);applyClayDesign(s,{toothStyle:'gap'})
  restoreTab(s,base,'Hair','Brows & lashes')
  assert.equal(s.head.teeth.length,-.2);assert.equal(s.look.clayDesign.toothStyle,'gap')
  restoreTab(s,base,'Face','Features')
  assert.deepEqual(clayPreset(s),clayPreset(base))
  assert.notEqual(s.head.teeth,base.head.teeth);assert.notEqual(s.head.smileStyle,base.head.smileStyle)
  assert.notEqual(s.look.creatorDental.TeethColor,base.look.creatorDental.TeethColor)
})

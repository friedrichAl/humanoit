import test from 'node:test'
import assert from 'node:assert/strict'
import {applyFinish,readSkin} from '../../src/skin/parameters.js'
import {changeSkin,copySkinFinish,editSkin,skinOffsets} from '../../src/app/clay-skin.js'
import {applyClayDesign,applyClayPreset,clayPreset} from '../../src/app/clay-presets.js'
import {designValues,effectiveDesign} from '../../src/app/clay-design.js'
import {restoreTab} from '../../src/app/reset.js'

const state=()=>({head:{expression:{smile:.4}},attachments:{},look:{clayFace:true,clayV15:true,skin:'#774433',skinMelanin:26,skinEye:68,clayDesign:designValues()}})
const legacy={skin:'#dc8866',blush:-.5,texture:1.5,roughness:.5,freckles:.4,wrinkles:-.25,bags:.5,age:64}
const resolve=s=>effectiveDesign({...s.look.clayDesign,...skinOffsets(s.look)})
test('parked legacy skin migrates once, keeps age offsets and follows subsequent native edits',()=>{
  const s=state()
  s.look.clayFace=false
  applyClayDesign(s,legacy)
  assert.equal(s.look.skinEye,68)
  assert.equal(s.look.skinTexture,undefined)
  s.look.clayFace=true
  applyClayDesign(s,s.look.clayDesign)
  assert.equal(s.look.skin,'#774433')
  assert.equal(s.look.skinFlush,16)
  assert.equal(s.look.skinRoughness,76)
  assert.equal(s.look.skinTexture,82.5)
  assert.equal(s.look.skinFreckles,40)
  assert.equal(s.look.skinLines,12)
  assert.equal(s.look.skinEye,62)
  for(const id of Object.keys(legacy))assert.equal(resolve(s)[id],effectiveDesign(legacy)[id],id)
  assert.equal(resolve(s).skinMelanin,0)
  s.look.skinRoughness=26
  const saved=JSON.parse(JSON.stringify(s))
  applyClayDesign(saved,saved.look.clayDesign)
  assert.equal(skinOffsets(saved.look).roughness,-.5)
  assert.equal(resolve(saved).roughness,effectiveDesign({...legacy,roughness:-.5}).roughness)
  assert.equal(saved.look.skinMelanin,26)
})
test('native finishes and pigment edits link supported channels, not parked settings or body-only controls',()=>{
  const s=state()
  changeSkin(s.look,look=>applyFinish(look,'Freckled'))
  assert.equal(resolve(s).freckles,.83)
  assert.equal(resolve(s).skinFreckleSize,123)
  assert.equal(resolve(s).skinFreckleDark,77)
  assert.equal(resolve(s).skinSun,29)
  assert.equal(resolve(s).skinMelanin,0)
  changeSkin(s.look,look=>{look.skinMelanin=-45;look.skinWarmth=33;look.skinBodyDefinition=10})
  const target=state()
  target.look.skinBodyDefinition=70
  applyClayPreset(target,JSON.parse(JSON.stringify(clayPreset(s))))
  assert.equal(target.look.skinMelanin,-45)
  assert.equal(target.look.skinWarmth,33)
  assert.equal(target.look.skinBodyDefinition,70)
  assert.equal(resolve(target).freckles,.83)
  assert.equal(target.head.expression.smile,.4)
  const receiver={skin:'#ac755d',skinBodyDefinition:93}
  copySkinFinish(receiver,s.look)
  assert.equal(receiver.skin,'#ac755d')
  assert.equal(receiver.skinBodyDefinition,93)
  assert.equal(receiver.skinWarmth,33)
})
test('signed ranges and texture endpoints fit the native schema; resets respect panel scope',()=>{
  const s=state(),base=state()
  applyClayDesign(base,legacy)
  for(const [id,key] of Object.entries({texture:'skinTexture',roughness:'skinRoughness',bags:'skinEye',wrinkles:'skinLines',blush:'skinFlush'})){
    editSkin(s.look,id,id==='texture'?0:-1)
    assert.equal(readSkin(s.look)[key],0)
    editSkin(s.look,id,id==='texture'?2:1)
    assert.equal(readSkin(s.look)[key],100)
  }
  restoreTab(s,base,'Style','Makeup')
  assert.equal(s.look.skinFlush,16)
  assert.equal(s.look.skinTexture,100)
  restoreTab(s,base,'Style','Textures')
  assert.equal(s.look.skinTexture,82.5)
  assert.equal(s.look.skinLines,100)
  restoreTab(s,base,'Style','Skin')
  assert.equal(s.look.skinLines,12)
  assert.equal(s.look.skinEye,62)
  assert.equal(resolve(s).skin,legacy.skin)
  restoreTab(s,state(),'Face','Shape')
  assert.deepEqual(skinOffsets(s.look),{})
})

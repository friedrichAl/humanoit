import test from 'node:test'
import assert from 'node:assert/strict'
import {settings,validateGroom} from '../../src/hair-studio/curves.js'
import {facialSettings} from '../../src/hair-studio/facial-hair.js'
import {applyClayDesign,applyClayPreset,clayPreset} from '../../src/app/clay-presets.js'
import {editGroom,groomValues,visibleGroom,linkScalp,migrateGroom} from '../../src/app/clay-groom.js'
import {hairGroups} from '../../src/app/clay-hair-fields.js'
import {copyV15} from '../../src/app/clay-controls.js'
import {restoreTab} from '../../src/app/reset.js'

const state=()=>({look:{clayFace:true,clayV15:true,hair:'none',showHair:true,hairColor:'#aa7733'},head:{expression:{jawOpen:.4}}})
const legacy={hairStyle:'ponytail',hairLength:-.4,hairVolume:.63,hairColor:'#975533',hairFringe:.3,hairCurl:.47,hairPart:-.33,hairRoughness:.68,
  hairGray:.45,beardStyle:'goatee',beardThickness:.4,beardColor:'#886644',moustacheStyle:'handlebar',moustacheCurve:-.6}
const read=s=>({...s.look.clayDesign,...groomValues(s.look)})
test('parked grooming migrates on activation, then follows native edits after reload',()=>{
  const s=state()
  s.look.clayFace=false
  applyClayDesign(s,legacy)
  assert.equal(s.look.groom,undefined)
  assert.equal(s.look.hairColor,'#aa7733')
  assert.equal(s.look.facialHair,undefined)
  s.look.clayFace=true
  applyClayDesign(s,s.look.clayDesign)
  const {groom,facialHair}=s.look
  validateGroom(groom,false,{project:true})
  assert.equal(s.look.hair,'studio')
  assert.equal(groom.cut,'tail')
  assert.equal(groom.length,74)
  assert.equal(groom.zones[1].length,118)
  assert.equal(facialHair.beard.thickness,40)
  assert.equal(facialHair.moustache.curve,-60)
  for(const [key,v] of Object.entries(legacy))assert.equal(read(s)[key],v,key)
  groom.cut='coils';groom.length=130;facialHair.beard.style='full'
  const saved=JSON.parse(JSON.stringify(s))
  applyClayDesign(saved,saved.look.clayDesign)
  assert.equal(read(saved).hairStyle,'curly')
  assert.equal(read(saved).hairLength,.5)
  assert.equal(read(saved).beardStyle,'full')
  assert.equal(read(saved).moustacheStyle,'handlebar')
})
test('all sculpted cuts round-trip through portable designs, including native limits',()=>{
  for(const [hairStyle] of hairGroups[0].controls[0].options){
    const s=state(),dest=state()
    applyClayDesign(s,{...legacy,hairStyle,hairLength:1,hairFringe:-1,hairVolume:-1})
    validateGroom(s.look.groom,false)
    applyClayPreset(dest,JSON.parse(JSON.stringify(clayPreset(s))))
    assert.equal(read(dest).hairStyle,hairStyle)
    assert.equal(read(dest).hairFringe,-1)
    assert.equal(read(dest).hairVolume,-1)
    assert.equal(read(dest).beardColor,legacy.beardColor)
    assert.equal(dest.head.expression.jawOpen,.4)
    const face={}
    copyV15(face,s.look);migrateGroom(face)
    assert.equal(groomValues(face).hairStyle,hairStyle)
  }
})
test('headwear and scalp visibility never erase facial pieces or change saved choices',()=>{
  const s=state(),l=s.look
  applyClayDesign(s,legacy)
  l.head='hat'
  assert.equal(visibleGroom(l).hairStyle,'none')
  assert.equal(visibleGroom(l).beardStyle,'goatee')
  l.clothing=false
  assert.equal(visibleGroom(l).hairStyle,'ponytail')
  l.showHair=false
  assert.equal(visibleGroom(l).hairStyle,'none')
  assert.equal(visibleGroom(l).moustacheStyle,'handlebar')
  assert.equal(clayPreset(s).design.hairStyle,'ponytail')
})
test('a fitted custom groom survives edits, rejected presets and reset',()=>{
  const s=state()
  const custom={...settings('custom'),pending:false,fit:{scale:100,height:100,depth:100,pitch:0,yaw:0,x:0,y:0,z:0,parting:0}}
  validateGroom(custom,true)
  Object.assign(s.look,{hair:'studio',groom:structuredClone(custom)})
  s.attachments={groom:{id:'original'}}
  applyClayDesign(s,{})
  const base=structuredClone(s)
  editGroom(s.look,'hairStyle','bob')
  editGroom(s.look,'hairVolume',.7)
  editGroom(s.look,'beardStyle','stubble')
  assert.deepEqual(s.look.groom,custom)
  assert.equal(s.look.sculptGroom.groom.cut,'bob')
  validateGroom(s.look.sculptGroom.groom,false)
  const before=structuredClone(s)
  assert.throws(()=>applyClayPreset(s,{design:legacy,gaze:{lookX:3}}))
  assert.deepEqual(s,before)
  restoreTab(s,base,'Hair','Hairstyle')
  assert.deepEqual(s.look.groom,custom)
  assert.deepEqual(s.attachments,base.attachments)
  assert.equal(s.look.sculptGroom,undefined)
  assert.equal(s.look.facialHair,undefined)
})
test('linking a native cut reads its current settings, protects guide edits and validates facial data',()=>{
  const s=state(),l=s.look
  applyClayDesign(s,{})
  l.hair='studio';l.groom={...settings('braid'),part:36,edits:[{op:'Comb',delta:[0,0,0],hits:[],t:0}]}
  const original=structuredClone(l.groom)
  linkScalp(l)
  assert.equal(read(s).hairStyle,'braids')
  assert.equal(read(s).hairPart,.36)
  editGroom(l,'hairStyle','short')
  assert.deepEqual(l.groom,original)
  assert.equal(read(s).hairStyle,'short')
  const clean=facialSettings({beard:{style:'invalid',length:300,color:'red'}})
  assert.equal(clean.beard.style,'none');assert.equal(clean.beard.length,100)
  assert.equal(clean.beard.color,'#43281f')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {applyClayDesign,clayPreset,copyClayAppearance} from '../../src/app/clay-presets.js'
import {clayPose,clayGaze} from '../../src/app/clay-expression.js'
import {restoreTab} from '../../src/app/reset.js'

const fresh=()=>({head:{expression:{lookX:.2},lashes:'ShortFine'},look:{clayFace:true,clayV15:true,hair:'none',showHair:true},attachments:{}})
const legacy={lashStyle:'dramatic',lashCurl:.8,lashColor:'#aa5511',detailLashes:.55,'eyePupil.L':.4,'eyePupil.R':-.25,
  'browHeight.R':.22,'irisSize.R':.35,iris:'#357050',mouthWidth:.3,lipStrength:.65,lipGloss:.3,freckles:.42,
  toothLength:.2,toothColor:'#ddaa99',gumColor:'#bc6666',hairStyle:'part',beardStyle:'full',moustacheStyle:'pencil'}

test('parked legacy face survives repeated Human reloads before Clay activation',()=>{
  for(const detailLashes of [0,.55]){
    const active=fresh(),design={...legacy,detailLashes}
    applyClayDesign(active,design)
    let s=fresh();s.look={clayFace:false,clayDesign:design}
    for(let i=0;i<2;i++){
      applyClayDesign(s,s.look.clayDesign)
      assert.equal(s.head.lashes,'ShortFine');assert.equal(s.look.creatorLashes,undefined)
      assert.equal(s.look.creatorEyes,undefined);assert.equal(s.look.groom,undefined)
      s=JSON.parse(JSON.stringify(s))
    }
    Object.assign(s.look,{clayFace:true,clayV15:true})
    applyClayDesign(s,s.look.clayDesign)
    assert.deepEqual(clayPreset(s),clayPreset(active))
  }
})

test('head transfer includes linked pupil, lash and dental materials without copying gaze or sharing edits',()=>{
  const source=fresh(),target=fresh()
  applyClayDesign(source,legacy)
  source.head.expression.lookX=-.6
  const saved=clayPreset(source)
  target.head={...structuredClone(source.head),expression:target.head.expression}
  copyClayAppearance(target,source)
  assert.deepEqual(clayPreset(target),{...saved,gaze:{lookX:.2,lookY:0}})
  target.look.creatorDental.TeethColor[0]=0
  target.look.creatorLashes.Curl=.1
  restoreTab(target,fresh(),'Eyes','Iris')
  assert.equal(clayPreset(target).design['eyePupil.L'],0)
  assert.equal(clayPreset(target).design.beardStyle,'full')
  assert.deepEqual(clayPreset(source),saved)
})

test('preview samples replace authored channels without mutating the resting pose',()=>{
  const gaze={lookX:.4,lookY:.25},expression={jawOpen:.7,smile:.8}
  const layout={rawNames:['jawOpen','mouthCornerPullL','mouthCornerPullR','eyeLookLeftL','eyeLookRightL','eyeLookLeftR','eyeLookRightR','eyeBlinkR']}
  const baseRaw=[.7,.8,.8,0,.4,0,.4,0],head={gaze,expression,layout,raw:baseRaw}
  const moving={...head,baseRaw,raw:[.1,.2,.2,.3,0,.5,0,1]}
  assert.deepEqual(clayGaze(moving),{lookX:-.4,lookY:.25})
  assert.equal(clayPose(moving).JawOpen,.1)
  assert.equal(clayPose(moving).Smile,.2)
  assert.equal(clayPose(moving)['Blink.R'],1)
  assert.equal(clayPose(head).JawOpen,.7)
  assert.deepEqual(clayGaze(head),{lookX:.4,lookY:.25})
})

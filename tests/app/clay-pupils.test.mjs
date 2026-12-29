import test from 'node:test'
import assert from 'node:assert/strict'
import {checkedPair,defaultEyes} from '../../src/portrait/creator-eyes.js'
import {applyClayDesign,applyClayPreset,clayPreset} from '../../src/app/clay-presets.js'
import {setPupil,pupilOffsets} from '../../src/app/clay-pupils.js'
import {restoreTab} from '../../src/app/reset.js'

const state=()=>({head:{},look:{clayFace:true,clayV15:true,creatorEyes:structuredClone(defaultEyes)}})
test('legacy pupil sizes stay parked until Clay activation and migrate once',()=>{
  const s=state()
  s.look.clayFace=false
  applyClayDesign(s,{'eyePupil.L':-1,'eyePupil.R':1})
  assert.deepEqual(s.look.creatorEyes,defaultEyes)
  s.look.clayFace=true
  applyClayDesign(s,s.look.clayDesign)
  const {EyeLeft,EyeRight}=checkedPair(s.look.creatorEyes)
  assert.equal(EyeLeft.Pupil.Dilation,.85)
  assert.equal(EyeRight.Pupil.Dilation,1.2)
  s.look.creatorEyes.EyeRight.Pupil.Dilation=1.075
  applyClayDesign(s,s.look.clayDesign)
  assert.deepEqual(pupilOffsets(s.look),{'eyePupil.L':-1,'eyePupil.R':.5})
})
test('presets and resets transfer dilation without disturbing other eye settings',()=>{
  const base=state(),s=state()
  setPupil(base,'L',-1)
  setPupil(base,'R',1)
  s.look.creatorEyes.EyeRight.Pupil.Feather=.8
  applyClayPreset(s,clayPreset(base))
  assert.deepEqual(pupilOffsets(s.look),pupilOffsets(base.look))
  for(const [tab,sub] of [['Eyes','Iris'],['Eyes','Presets'],['Face','Shape']]){
    setPupil(s,'R',0)
    restoreTab(s,base,tab,sub)
    assert.equal(s.look.creatorEyes.EyeRight.Pupil.Dilation,1.2)
    assert.equal(s.look.creatorEyes.EyeRight.Pupil.Feather,.8)
  }
  const unlinked=state()
  unlinked.look.creatorEyes.EyeLeft.Pupil.Dilation=1.1
  restoreTab(s,unlinked,'Eyes','Iris')
  assert.equal(s.look.creatorEyes.EyeLeft.Pupil.Dilation,1.1)
  assert.equal(pupilOffsets(s.look)['eyePupil.L'],0)
})

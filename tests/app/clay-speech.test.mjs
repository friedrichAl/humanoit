import test from 'node:test'
import assert from 'node:assert/strict'
import {blendSpeech,claySpeechPlayer} from '../../src/app/clay-speech.js'
import {clayPose} from '../../src/app/clay-expression.js'
import {clayOnlyBlocked} from '../../src/app/clay-guard.js'
import {bakeCues} from '../../src/motion/voice-cues.js'
import {readVoice,voiceRate} from '../../src/motion/voice.js'

const head={expression:{jawOpen:.52,smile:.7,cornerL:.3,lookX:-.4,browInner:.6,blinkR:.2,cheekRaise:.45},rawExpression:{eyeWidenL:.7,jawOpen:.48}}
const base=clayPose(head)
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,`${a} != ${b}`)
function track(cues){
  const pack=bakeCues({mouthCues:cues},voiceRate*2)
  const n=new DataView(pack.buffer).getUint32(8,true)
  const names=JSON.parse(new TextDecoder().decode(pack.subarray(16,16+n))).reverse()
  return [readVoice(pack,names),names]
}

test('all nine cue shapes survive named-channel encoding and produce distinct Clay poses',()=>{
  const cues=[...'XABCDEFGH'].map((value,i)=>({value,start:i/5,end:(i+1)/5}))
  const player=claySpeechPlayer({head},...track(cues))
  const poses=cues.map(c=>clayPose(player.pose(c.start+.1).head))
  assert.equal(new Set(poses.map(p=>JSON.stringify(p))).size,9)
  const [rest,press,teeth,wide,open,oh,oo,bite,l]=poses
  assert.equal(rest.JawOpen,0);assert.equal(rest.Smile,.7)
  assert.equal(press.JawOpen,0);assert.equal(press.lipContact,1);assert.ok(press.purse>0)
  assert.ok(teeth.JawOpen<wide.JawOpen&&wide.JawOpen<open.JawOpen)
  assert.ok(oo.purse>oh.purse&&oh.funnel>.8&&oo.JawOpen<oh.JawOpen)
  assert.ok(bite.upperLip>.45&&bite.JawOpen<.12);assert.ok(l.JawOpen>teeth.JawOpen)
  for(const p of poses)for(const k of ['Blink.R','BrowLift.L','widen','cheekRaise'])assert.equal(p[k],base[k])
})

test('cue boundaries blend on the audio clock, gaps rest and random seeking does not accumulate',()=>{
  const player=claySpeechPlayer({head},...track([{start:.2,end:.5,value:'D'},{start:.5,end:.74,value:'E'}]))
  const at=t=>clayPose(player.pose(t).head)
  const before=at(.44),boundary=at(.5),after=at(.56)
  close(boundary.funnel,after.funnel/2);assert.ok(before.JawOpen>boundary.JawOpen&&boundary.JawOpen>after.JawOpen)
  assert.deepEqual(at(0),at(1.99));assert.equal(at(1).JawOpen,0)
  assert.deepEqual(at(.5),boundary);assert.deepEqual(clayPose(head),base)
})

test('live solves preserve authored expression, respect presses, blend blink and suppress residual opening',()=>{
  const raw={jawOpen:.8,mouthLipsTogetherUL:1,mouthLipsTogetherUR:1,mouthUpperLipRaiseL:.5,mouthFunnelUL:.8,eyeBlinkR:1}
  assert.deepEqual(blendSpeech(base,raw,0),base)
  const pose=blendSpeech(base,raw)
  assert.equal(pose.JawOpen+pose.upperLip+pose.funnel+pose.lowerLip,0)
  assert.equal(pose['Blink.R'],1);assert.equal(pose['Blink.L'],base['Blink.L'])
  const half=blendSpeech(base,raw,.5)
  close(half['Blink.R'],.6);close(half.JawOpen,base.JawOpen/2)
})

test('keeping a sampled frame changes only selected expression groups, never the original',()=>{
  const saved=structuredClone(head),project={head:structuredClone(head)}
  let weight=0
  const player=claySpeechPlayer({head},...track([{start:0,end:2,value:'E'}]),()=>weight)
  assert.deepEqual(clayPose(player.pose(.5).head),base)
  weight=1
  const expected=clayPose(player.pose(.5).head)
  player.apply(project)
  assert.deepEqual(clayPose(project.head),expected);assert.deepEqual(head,saved)
  assert.equal(project.head.expression.lookX,-.4);assert.equal(project.head.expression.browInner,.6)
  assert.equal(project.head.rawExpression.eyeWidenL,.7);assert.equal(project.head.rawExpression.jawOpen,undefined)
})

test('cue import rejects bad timing, unknown shapes and overlapping ranges',()=>{
  const ok={start:.2,end:.45,value:'C'}
  for(const bad of [[],[ok,ok],[null],[{...ok,value:'constructor'}],[{...ok,start:-1}],[{...ok,end:.2}],[{...ok,end:3}],[{...ok,start:'0'}]])assert.throws(()=>track(bad),/cue/i)
  assert.equal(clayOnlyBlocked('Animation','Voice'),false)
  assert.equal(clayOnlyBlocked('Animation','Bake'),true)
})

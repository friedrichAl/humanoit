import test from 'node:test'
import assert from 'node:assert/strict'
import {dialoguePlan,dialogueEyes} from '../../src/app/clay-dialogue.js'
import {claySpeechPlayer} from '../../src/app/clay-speech.js'
import {clayPose} from '../../src/app/clay-expression.js'

const names=['jawOpen','eyeBlinkL','eyeLookRightL','eyeLookRightR','eyeLookDownL','eyeLookDownR']
const model={head:{gaze:{lookX:.25,lookY:-.1},expression:{lookX:.25,lookY:-.1,blinkR:.15,browInner:.4}}}
const track=(fn,length=8)=>({length,fps:50,frames:length*50,sampler:()=>t=>({raw:fn(t)})})
const speech=t=>[t>=2.2&&t<2.6?0:.45]

test('a phrase break attracts a blink; a glance settles back on the authored gaze',()=>{
  const clip=track(speech),plan=dialoguePlan(clip,names),t=plan.beats[0].at
  assert.ok(t>2.2&&t<2.6)
  const player=claySpeechPlayer(model,clip,names)
  const blink=clayPose(player.pose(t).head)
  assert.equal(blink['Blink.L'],1);assert.equal(blink['Blink.R'],1)
  const glance=player.pose(t+.25).head
  assert.ok(glance.gaze.lookX>.25&&glance.gaze.lookY<-.1)
  assert.equal(clayPose(glance)['Blink.R'],.15)
  const kept=structuredClone(model);player.apply(kept)
  assert.equal(kept.head.expression.lookX,glance.gaze.lookX)
  assert.equal(kept.head.expression.lookY,glance.gaze.lookY)
  assert.deepEqual(player.pose(t+1.2).head.gaze,model.head.gaze)
  assert.deepEqual(player.pose(t+.25).head,glance)
  assert.equal(model.head.expression.lookX,.25)
})

test('recorded blinks do not double up and native eye directions take precedence',()=>{
  const clip=track(t=>[...speech(t),t>2.28&&t<2.42?.8:0,.5,.7,.2,.4])
  const plan=dialoguePlan(clip,names)
  assert.ok(!plan.beats.some(b=>Math.abs(b.at-2.35)<.85))
  const player=claySpeechPlayer(model,clip,names),head=player.pose(2.35).head
  assert.equal(clayPose(head)['Blink.L'],.8)
  assert.equal(clayPose(head)['Blink.R'],.15)
  assert.equal(head.gaze.lookX,.6);assert.ok(Math.abs(head.gaze.lookY+.3)<1e-6)
  const locked=claySpeechPlayer(model,clip,names,()=>1,()=>'locked')
  assert.deepEqual(locked.pose(2.35).head.gaze,model.head.gaze)
})

test('eye mode and speech strength changes are immediate without moving the playhead',()=>{
  const clip=track(speech),t=dialoguePlan(clip,names).beats[0].at
  let mode='recorded',strength=1
  const player=claySpeechPlayer(model,clip,names,()=>strength,()=>mode)
  assert.equal(clayPose(player.pose(t).head)['Blink.L'],0)
  mode='locked'
  assert.equal(clayPose(player.pose(t).head)['Blink.L'],1)
  assert.deepEqual(player.pose(t+.25).head.gaze,model.head.gaze)
  mode='conversation';strength=0
  assert.deepEqual(clayPose(player.pose(t).head),clayPose(model.head))
  assert.deepEqual(player.pose(t+.25).head.gaze,model.head.gaze)
})

test('ten-minute dialogue stays bounded, repeatable and neutral at the loop seam',()=>{
  const clip=track(t=>[t%4<3.5?.4:0],600),plan=dialoguePlan(clip,names)
  assert.equal(dialoguePlan(clip,names),plan)
  assert.ok(plan.beats.length>100&&plan.beats.length<220)
  assert.equal(dialogueEyes(plan,0),null);assert.equal(dialogueEyes(plan,600),null)
  const player=claySpeechPlayer(model,clip,names),keys=[]
  for(let i=0;i<clip.frames;i++){
    const head=player.pose(i/50).head,{lookX,lookY}=head.gaze
    assert.ok(Math.abs(lookX)<=1&&Math.abs(lookY)<=1)
    if(i%251===0)keys.push([i,head])
  }
  for(const [i,expected] of keys.reverse())assert.deepEqual(player.pose(i/50).head,expected)
  assert.deepEqual(dialoguePlan(track(()=>[0]),names).beats,[])
})

import {clayPose,setSpeechPose} from './clay-expression.js'
import {dialoguePlan,dialogueEyes} from './clay-dialogue.js'
import {readGaze,setGaze} from './gaze-state.js'
import {articulation,clayValues} from './clay-controls.js'

const clamp=x=>Math.max(0,Math.min(1,x))
const mouth=['JawOpen',...articulation.map(c=>c.id)]
// A solve is absolute, including zeroes (silence). Keep expression in the
// corners, but yield enough during rounded vowels for a smile to form an O.
export function blendSpeech(base,raw,amount=1){
  const voice=clayPose({rawExpression:raw}),weight=clamp(amount)
  const pair=k=>((raw[k+'L']??0)+(raw[k+'R']??0))/2
  const lips=k=>Math.max(pair(k+'U'),pair(k+'D'))
  const closed=clamp(Math.max(lips('mouthLipsTogether'),lips('mouthPress'),pair('mouthLipsPress'),pair('mouthStretchLipsClose')))
  const bite=pair('mouthLowerLipBite'),open=1-closed
  voice.JawOpen=clamp(voice.JawOpen+.32*(raw.jawOpenExtreme??0))*open*(1-.45*bite)
  voice.purse=Math.max(voice.purse,.17*closed)
  voice.funnel=Math.max(voice.funnel,.65*lips('mouthLipsTowards'))*open
  voice.upperLip=Math.max(voice.upperLip,.52*bite)*open
  voice.lowerLip*=open*(1-bite)
  voice.lipContact=Math.max(voice.lipContact,closed,.12*bite)
  voice.stretch=Math.max(voice.stretch,.48*pair('mouthCornerWide'))
  const pose={...base}
  for(const k of mouth)pose[k]+=weight*(voice[k]-base[k])
  const round=Math.max(voice.purse,voice.funnel)
  for(const k of ['Smile','Frown','Corner.L','Corner.R']){
    const target=(base[k]+voice[k]*(1-Math.abs(base[k])))*(1-.78*round)
    pose[k]+=weight*(target-base[k])
  }
  for(const side of ['L','R']){
    const k='Blink.'+side
    pose[k]+=weight*(1-base[k])*voice[k]
  }
  return clayValues(pose)
}

// Speech changes the Clay attachment only. Never deform the hidden Human
// mesh, mutate the fitted head or feed a previous preview back into the mix.
export function claySpeechPlayer(model,clip,names,strength=()=>1,eyes=()=>'conversation'){
  const sample=clip.sampler(),base=clayPose(model.head),origin=model.head.gaze??readGaze(model.head)
  const plan=dialoguePlan(clip,names)
  const keys=names.map((name,i)=>[name,i]).filter(([name])=>/^(jaw|mouth|eyeBlink|eyeLook)/.test(name))
  let frame,pose,blink,gaze
  function apply(s){
    if(!pose)throw Error('Choose a voice frame first.')
    setSpeechPose(s.head,pose,blink)
    if(gaze)setGaze(s.head,gaze.lookX,gaze.lookY)
  }
  return {apply,get model(){return frame},pose(time){
    const {raw}=sample(time),values={}
    for(const [name,i] of keys)if(raw[i])values[name]=raw[i]
    const weight=clamp(strength()),mode=eyes()
    const beat=weight&&mode!=='recorded'&&dialogueEyes(plan,time)
    if(beat?.blink)for(const side of ['L','R']){
      const key='eyeBlink'+side
      values[key]=Math.max(values[key]??0,beat.blink)
    }
    pose=blendSpeech(base,values,weight)
    blink=weight>0&&!!(values.eyeBlinkL||values.eyeBlinkR)
    gaze=null
    if(mode!=='locked'&&weight){
      const pair=k=>((values['eyeLook'+k+'L']??0)+(values['eyeLook'+k+'R']??0))/2
      const x=plan.hasGaze?pair('Right')-pair('Left'):mode==='conversation'&&beat?.x
      const y=plan.hasGaze?pair('Up')-pair('Down'):mode==='conversation'&&beat?.y
      if(x||y||plan.hasGaze){
        const axis=(v,d)=>plan.hasGaze?v+weight*(d-v):v+weight*d*(1-Math.abs(v))
        gaze={lookX:axis(origin.lookX,x),lookY:axis(origin.lookY,y)}
      }
    }
    frame={...model,head:{...model.head,rawExpression:{...model.head.rawExpression}}}
    apply(frame)
    if(gaze)frame.head.gaze=gaze
    return frame
  }}
}

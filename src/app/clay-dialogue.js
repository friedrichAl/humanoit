// Plan once from the mouth track, not wall time or the coarse waveform bars.
// A seek, repeat or change of playback speed must produce the same face.
const smooth=x=>{
  const t=Math.max(0,Math.min(1,x))
  return t*t*(3-2*t)
}
const plans=new WeakMap()
export function dialoguePlan(clip,names){
  if(plans.has(clip))return plans.get(clip)
  const sample=clip.sampler(),rests=[],beats=[]
  const mouth=[],blink=[],look=[]
  names.forEach((name,i)=>{
    if(/^(jawOpen|mouth(Funnel|Stretch|Press|Lips|UpperLip|LowerLip))/.test(name))mouth.push(i)
    if(/^eyeBlink/.test(name))blink.push(i)
    if(/^eyeLook/.test(name))look.push(i)
  })
  let quiet=0,spoken=false,hasGaze=false,lastBlink=-10
  const recorded=[]
  for(let i=0;i<clip.frames;i++){
    const t=i/clip.fps,{raw}=sample(t)
    if(blink.some(j=>raw[j]>.18)){
      if(t-lastBlink>.3)recorded.push(t)
      lastBlink=t
    }
    if(!hasGaze&&look.some(j=>raw[j]>.01))hasGaze=true
    if(mouth.some(j=>raw[j]>.065)){
      if(spoken&&t-quiet>=.14)rests.push(quiet+Math.min(.16,(t-quiet)*.45))
      spoken=true;quiet=(i+1)/clip.fps
    }
  }
  // Prefer phrase breaks. During continuous delivery vary the fallback
  // spacing and don't insert an extra blink near a performed one.
  let previous=0,r=0,b=0
  for(let i=0;spoken;i++){
    const target=previous+(i===0?2.65:3.85+.85*Math.sin(i*2.4))
    while(r<rests.length&&rests[r]<target-.85)r++
    const at=rests[r]<=target+1?rests[r]:target
    if(at>clip.length-.32)break
    while(b<recorded.length&&recorded[b]<at-.85)b++
    previous=at
    if(recorded[b]<=at+.85)continue
    const hold=Math.min(.48+.19*(1+Math.cos(i*1.7)),clip.length-at-.2)
    const glance=i%3!==1&&hold>.28
    beats.push({at,hold,x:glance?(i%2?-.21:.18):0,y:glance?(i%4===2?.055:-.09):0})
  }
  const plan={beats,hasGaze}
  plans.set(clip,plan)
  return plan
}

export function dialogueEyes(plan,time){
  const beat=plan.beats.find(b=>time>=b.at-.1&&time<=b.at+b.hold+.16)
  if(!beat)return null
  const t=time-beat.at
  const blink=smooth((t+.1)/.09)*(1-smooth((t-.035)/.155))
  const glance=smooth((t+.025)/.095)*(1-smooth((t-beat.hold)/.16))
  return {blink,x:glance*beat.x,y:glance*beat.y}
}

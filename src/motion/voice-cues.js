import {voiceRate,voiceFps,maxVoiceSeconds} from './voice.js'

// Rhubarb mouthCues in seconds. Encode ordinary named face channels so the
// existing project attachment, timeline and audio clock need no new format.
const shapes={
  X:{}, // rest
  A:{mouthLipsTogether:1,mouthPress:.5}, // M B P
  B:{jawOpen:.09,mouthStretch:.52,mouthUpperLipRaise:.16}, // teeth together
  C:{jawOpen:.36,mouthStretch:.64,mouthLowerLipDepress:.19}, // E
  D:{jawOpen:.79,mouthLowerLipDepress:.32}, // AH
  E:{jawOpen:.58,mouthFunnel:.92,mouthLipsPurse:.12}, // OH
  F:{jawOpen:.13,mouthFunnel:.85,mouthLipsPurse:.96}, // OO W
  G:{jawOpen:.16,mouthLowerLipBite:.94,mouthUpperLipRaise:.52}, // F V
  H:{jawOpen:.27,mouthUpperLipRaise:.19,tongueTipUp:.9} // L
}
const channels=Object.keys(Object.assign({},...Object.values(shapes))).flatMap(key=>{
  const suffixes=/^(jaw|tongue)/.test(key)?['']:/^(mouthStretch|mouthLowerLipBite|mouthUpperLipRaise|mouthLowerLipDepress)$/.test(key)?['L','R']:['UL','UR','DL','DR']
  return suffixes.map(s=>[key+s,key])
})
export function bakeCues(data,samples){
  const duration=samples/voiceRate,cues=data?.mouthCues
  if(!Number.isInteger(samples)||duration<1/voiceFps||duration>maxVoiceSeconds||!Array.isArray(cues)||!cues.length||cues.length>30000)
    throw Error('Expected a mouthCues array with timed A–H or X shapes.')
  const spans=[]
  let last=0
  for(const [index,cue] of cues.entries()){
    const {start,end,value}=cue??{}
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<last||start>=duration||end<=start||end>duration+.02||typeof value!=='string'||!Object.hasOwn(shapes,value))
      throw Error('Check cue order, recording duration and shape at cue '+(index+1)+'.')
    if(start>last)spans.push({start:last,end:start,value:'X'})
    spans.push(cue);last=end
  }
  if(last<duration)spans.push({start:last,end:duration,value:'X'})
  const names=new TextEncoder().encode(JSON.stringify(channels.map(([name])=>name)))
  const frames=Math.floor(samples*voiceFps/voiceRate),width=channels.length
  const pack=new Uint8Array(16+names.length+frames*width*2),view=new DataView(pack.buffer)
  pack.set([85,72,86,49]);pack.set(names,16)
  view.setUint32(4,samples,true);view.setUint32(8,names.length,true);view.setUint32(12,width,true)
  let index=0,offset=16+names.length
  for(let i=0;i<frames;i++){
    const t=i/voiceFps
    while(index+1<spans.length&&t>=spans[index].end)index++
    const span=spans[index],before=t-span.start<span.end-t,other=spans[index+(before?-1:1)]
    // Crossfade either side of a boundary, retaining a plateau even for
    // short closures. Never depend on the previous sampled frame when seeking.
    let mix=0
    if(other){
      const radius=Math.min(.045,.4*(span.end-span.start),.4*(other.end-other.start))
      const u=.5*Math.max(0,1-Math.min(t-span.start,span.end-t)/radius)
      mix=u*u*(3-2*u)
    }
    for(const [,key] of channels){
      const a=shapes[span.value][key]??0,b=other?shapes[other.value][key]??0:0
      view.setUint16(offset,Math.round(65535*(a+(b-a)*mix)),true);offset+=2
    }
  }
  return pack
}

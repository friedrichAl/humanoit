// Native mouthHeight is the vertical position of the whole mouth, not
// the sculpt's vertical scaling. Keep that scale and lateral offset local.
const shape={mouthWidth:'mouthWidth',mouthY:'mouthHeight',mouthDepth:'mouthDepth',mouthCurve:'cornerLift',mouthUpper:'upperLip',mouthLower:'lowerLip'}
const paint={lipTint:'lipColor',lipStrength:'lipTint',lipLowerColor:'lipLowerColor',lipLowerMix:'lipLowerMix',lipGloss:'lipGloss'}
const fields={...shape,...paint}
const flag=id=>'linked.'+id
export const mouthFlags=Object.keys(fields).map(flag)
export const mouthControl=id=>Object.hasOwn(fields,id)
const color=id=>id==='lipTint'||id==='lipLowerColor'
export function mouthValues(look,values){
  const out={}
  for(const [id,key] of Object.entries(fields))if(look.clayDesign?.[flag(id)]){
    const v=shape[id]?values?.[key]:look[key]
    if(v!=null)out[id]=color(id)?v:v/100
  }
  return out
}
export function editMouth(s,id,value){
  const target=shape[id]?((s.head??={}).values??={}):s.look
  target[fields[id]]=color(id)?value:value*100
  const d=s.look.clayDesign
  d[flag(id)]=1
  delete d[id]
}
export function migrateMouth(s,defaults,preset){
  const d=s.look.clayDesign
  for(const id of Object.keys(fields)){
    if(d[flag(id)]?preset:d[id]!==defaults[id])editMouth(s,id,d[id])
  }
}
export function restoreMouth(s,base,controls){
  const d=s.look.clayDesign,b=base.look.clayDesign
  for(const {id} of controls){
    if(!mouthControl(id)||!d[flag(id)]&&!b?.[flag(id)])continue
    const src=shape[id]?base.head?.values:base.look,dst=shape[id]?((s.head??={}).values??={}):s.look
    const key=fields[id]
    if(src?.[key]==null)delete dst[key]
    else dst[key]=src[key]
    d[flag(id)]=b?.[flag(id)]??0
  }
}
export function copyMouthPaint(s,source){
  for(const [id,key] of Object.entries(paint))if(s.look.clayDesign?.[flag(id)])s.look[key]=source.look[key]
}

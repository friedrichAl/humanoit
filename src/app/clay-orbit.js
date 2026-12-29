import {Color} from 'three'
import {defaultEyes,eyeLimits,pairFor} from '../portrait/creator-eyes.js'

// The Human shape rig is symmetric. Store its mean there, and only the
// signed difference in the sculpt so one-sided edits remain reversible.
const shapes={eyeSize:'eyeSize',eyeHeight:'eyeHeight',eyeSpacing:'eyeSpace',eyeDepth:'eyeDepth',eyeTilt:'eyeTilt',eyeAperture:'eyeOpen',
  browHeight:'browHeight',browArch:'browArch',browDepth:'browDepth'}
const brows={browThickness:'browDensity',browLength:'browLength'}
const paired={...shapes,...brows}
const ids=[...Object.keys(paired),'browColor','eyeGloss','irisSize.L','irisSize.R','iris','sclera']
const flag=id=>'linked.'+id
export const orbitFlags=ids.map(flag)
const sides=['L','R']
const eye=side=>side==='L'?'EyeLeft':'EyeRight'
const hex=c=>'#'+new Color(...c).getHexString()
const tint=color=>[...new Color(color).toArray(),1]
const limit=x=>Math.max(-1,Math.min(1,x))
const clean=x=>Math.round(limit(x)*1e12)/1e12
const [min,max]=eyeLimits.Cornea.Size,rest=defaultEyes.EyeLeft.Cornea.Size
const encode=(v,zero,lo=0,hi=100)=>zero+v*(v<0?zero-lo:hi-zero)
const decode=(v,zero,lo=0,hi=100)=>clean((v-zero)/(v<zero?zero-lo:hi-zero))
const center=id=>id==='browThickness'?68:50

export function orbitValues(look,values){
  const d=look.clayDesign??{},out={},linked=id=>d[flag(id)]===1
  for(const [id,key] of Object.entries(paired))if(linked(id)){
    const mean=shapes[id]?(values?.[key]??0)/100:decode(look[key]??center(id),center(id))
    for(const side of sides)out[id+'.'+side]=clean(mean+(d[id+'.'+side]??0))
  }
  if(linked('browColor')&&look.browColor)out.browColor=look.browColor
  if(linked('eyeGloss'))out.eyeGloss=decode(look.eyeWetness??62,62)
  if(look.creatorEyes){
    for(const side of sides){
      const record=look.creatorEyes[eye(side)]
      if(linked('irisSize.'+side))out['irisSize.'+side]=decode(record.Cornea.Size,rest,min,max)
      if(linked('iris'))out['irisColor.'+side]=hex(record.Iris.GlobalTint)
    }
    if(linked('iris')){
      out.iris=out['irisColor.L']
      out.irisSplit=+(!!d.irisSplit||out.iris!==out['irisColor.R'])
    }
    const white=look.creatorEyes.EyeLeft.Sclera
    if(linked('sclera'))out.sclera=white.bUseCustomTint?hex(white.Tint):'#fff4de'
  }
  return out
}

// Never mutate a named Creator preset or copy the entire left eye onto the right.
function updateEyes(s,edit){
  const pair=pairFor(s.look,s.preset)
  s.look.creatorEyes=Object.fromEntries(sides.map(side=>{
    const key=eye(side),record=pair[key]
    return [key,{...record,...edit(record,side)}]
  }))
}
function link(s,id,d,patch){
  const {look,head}=s,design=look.clayDesign
  design[flag(id)]=1
  if(paired[id]){
    const l=d[id+'.L'],r=d[id+'.R'],mean=(l+r)/2
    if(shapes[id])(head.values??={})[shapes[id]]=mean*100
    else look[brows[id]]=encode(mean,center(id))
    design[id+'.L']=(l-r)/2;design[id+'.R']=(r-l)/2
  }else if(id==='browColor')look.browColor=d.browColor
  else if(id==='eyeGloss')look.eyeWetness=encode(d.eyeGloss,62)
  else if(id.startsWith('irisSize.'))updateEyes(s,({Cornea},side)=>id.endsWith(side)?
    {Cornea:{...Cornea,Size:encode(d[id],rest,min,max)}}:{})
  else if(id==='iris'){
    design.irisSplit=d.irisSplit
    updateEyes(s,({Iris},side)=>{
      const key='irisColor.'+side
      if(patch&&d.irisSplit&&!Object.hasOwn(patch,key)&&!Object.hasOwn(patch,'irisSplit'))return {}
      return {Iris:{...Iris,GlobalTint:tint(d.irisSplit?d[key]:d.iris)}}
    })
  }else if(id==='sclera')updateEyes(s,({Sclera})=>({Sclera:{...Sclera,bUseCustomTint:true,Tint:tint(d.sclera)}}))
  if(!paired[id])for(const key of keys(id))delete design[key]
}
function keys(id){
  if(id==='iris')return ['iris','irisColor.L','irisColor.R']
  if(paired[id])return [id+'.L',id+'.R']
  return [id]
}
const controls=new Set(ids.flatMap(keys).map(k=>k.split('.')[0]))
export const orbitControl=id=>controls.has(id)
export function editOrbit(s,patch){
  const design=s.look.clayDesign,d={...design,...orbitValues(s.look,s.head?.values),...patch}
  let handled=false
  for(const id of ids)if(keys(id).some(k=>Object.hasOwn(patch,k))){link(s,id,d,patch);handled=true}
  return handled
}
export function migrateOrbit(s,defaults,preset){
  const d=s.look.clayDesign
  for(const id of ids){
    // Saved projects already contain native values; browser presets carry
    // resolved sculpt values and need to be encoded again at the destination.
    if(d[flag(id)]&&!preset)continue
    if(!d[flag(id)]&&!keys(id).some(k=>d[k]!==defaults[k]))continue
    link(s,id,{...d})
  }
}
export function restoreOrbit(s,base,fields){
  const d=s.look.clayDesign,b=base.look.clayDesign??{}
  for(const id of ids){
    const key=flag(id)
    if(!fields.some(c=>c.id===id.split('.')[0])||!d[key]&&!b[key])continue
    d[key]=b[key]??0
    if(shapes[id]){
      const values=(s.head??={}).values??={},name=shapes[id]
      if(base.head?.values?.[name]==null)delete values[name]
      else values[name]=base.head.values[name]
    }else if(brows[id]||id==='eyeGloss'||id==='browColor'){
      const name=brows[id]??(id==='eyeGloss'?'eyeWetness':id)
      if(base.look[name]==null)delete s.look[name]
      else s.look[name]=base.look[name]
    }else updateEyes(s,(record,side)=>{
      const saved=pairFor(base.look,base.preset)[eye(side)]
      if(id.startsWith('irisSize.'))return id.endsWith(side)?{Cornea:{...record.Cornea,Size:saved.Cornea.Size}}:{}
      if(id==='iris')return {Iris:{...record.Iris,GlobalTint:[...saved.Iris.GlobalTint]}}
      return {Sclera:{...record.Sclera,bUseCustomTint:saved.Sclera.bUseCustomTint,Tint:[...saved.Sclera.Tint]}}
    })
  }
}

// A head-only transfer keeps the destination's unrelated material settings.
export function copyOrbit(s,source){
  const design=s.look.clayDesign
  if(!design)return
  const resolved={...design,...orbitValues(source.look,source.head.values)}
  for(const id of ids)if(design[flag(id)]&&!shapes[id])link(s,id,resolved)
}

import {settings,retiredCut,cuts as studioCuts} from '../hair-studio/curves.js'
import {facialParts,facialSettings} from '../hair-studio/facial-hair.js'
import {hairGroups} from './clay-hair-fields.js'
import {beardGroups} from './clay-beard-fields.js'

// Keep the authored variant for silhouettes with no exact strand equivalent.
const cuts={bob:'bob',curly:'coils',ponytail:'tail',braids:'braid',long:'silk',medium:'waves',messy:'cascade'}
const reverse=Object.fromEntries(Object.entries(cuts).map(([style,cut])=>[cut,style]))
const family=style=>style==='none'||style==='bun'?style:cuts[style]?'studio':'crop'
const sculptOnly=['hairCrown','hairGray','hairLine','hairTemples','hairTexture']
const scalp=hairGroups[0].controls.filter(c=>!sculptOnly.includes(c.id)),facial=beardGroups.flatMap(g=>g.controls)
const defaults=Object.fromEntries([...scalp,...facial].map(c=>[c.id,c.default]))
const rounded=x=>Math.round(x*1e10)/1e10
const lengths=x=>100+x*(x<0?65:60)
const offset=x=>rounded((x-100)/(x<100?65:60))
const protect=g=>g&&(g.cut==='custom'||retiredCut(g.cut)||g.edits?.length||g.libraryId||g.recentId||g.lockGroups?.length||g.guideWidths||g.rootOffsets)
export const groomControl=id=>Object.hasOwn(defaults,id)
export const groomFlags=['nativeScalp','nativeFacialHair']
const localKey=(part,key)=>part+key[0].toUpperCase()+key.slice(1)

export function scalpLabel(look){
  if(look.hair==='studio')return Object.hasOwn(studioCuts,look.groom?.cut)?studioCuts[look.groom.cut]:null
  return look.hair==='crop'?'Crop':look.hair==='bun'?'Bun':null
}
export function linkScalp(look){
  if(!scalpLabel(look))return
  delete look.sculptGroom
  const d=look.clayDesign??={}
  d.nativeScalp=1
  d.hairStyle=look.hair==='crop'?'short':'none'
  look.showHair=true
}
export function groomValues(look){
  const d=look.clayDesign??{},out={}
  if(d.nativeScalp){
    const source=look.sculptGroom??look,g=source.groom
    const style=d.hairStyle??'none'
    out.hairStyle=source.hair==='studio'?(reverse[g?.cut]??'medium'):
      source.hair==='crop'?(family(style)==='crop'?style:'short'):source.hair==='bun'?'bun':'none'
    out.hairColor=source.hairColor??defaults.hairColor
    if(g){
      out.hairLength=offset(g.length)
      out.hairVolume=rounded(g.volume/(g.volume<0?30:100))
      out.hairPart=rounded(g.part/100)
      out.hairCurl=rounded(g.curl/100)
      out.hairRoughness=rounded(1-g.gloss/100)
      out.hairFringe=offset(g.zones?.[1]?.length??100)
    }
  }
  if(d.nativeFacialHair){
    const records=facialSettings(look.facialHair)
    for(const part of facialParts)for(const [key,v] of Object.entries(records[part])){
      out[localKey(part,key)]=typeof v==='number'?rounded(v/100):v
    }
  }
  return out
}
export function visibleGroom(look){
  const out=groomValues(look)
  if(look.showHair===false||look.clothing!==false&&look.head&&look.head!=='none')out.hairStyle='none'
  return out
}
function applyScalp(look,d,changed){
  // Never repurpose guide edits or an imported asset for a different cut.
  // For those projects use a separate built-in Hair Studio recipe.
  const separate=!!look.sculptGroom||protect(look.groom)||(!look.clayDesign.nativeScalp&&look.groom&&look.groom.cut!==cuts[d.hairStyle])
  const target=separate?(look.sculptGroom={...look.sculptGroom}):look
  const old=target.groom,cut=cuts[d.hairStyle]??old?.cut??'waves'
  const g=target.groom=old&&old.cut===cut?{...old}:settings(cut)
  target.hair=family(d.hairStyle)
  target.hairColor=d.hairColor
  if((!changed||changed==='hairStyle')&&target.hair!=='none')look.showHair=true
  Object.assign(g,{length:lengths(d.hairLength),volume:d.hairVolume*(d.hairVolume<0?30:100),
    part:d.hairPart*100,curl:d.hairCurl*100,gloss:(1-d.hairRoughness)*100})
  if(d.hairFringe||g.zones?.[1]?.length!=null){
    g.zones={...g.zones,1:{...g.zones?.[1],length:lengths(d.hairFringe)}}
  }
  const design=look.clayDesign
  design.nativeScalp=1
  design.hairStyle=d.hairStyle
  for(const id of ['hairLength','hairVolume','hairPart','hairCurl','hairRoughness','hairFringe','hairColor'])delete design[id]
}
function applyFacial(look,d){
  const records=facialSettings()
  for(const part of facialParts)for(const key of Object.keys(records[part])){
    const id=localKey(part,key),v=d[id]
    records[part][key]=typeof v==='number'?v*100:v
    delete look.clayDesign[id]
  }
  look.facialHair=facialSettings(records)
  look.clayDesign.nativeFacialHair=1
}
export function editGroom(look,id,value){
  const d={...defaults,...look.clayDesign,...groomValues(look),[id]:value}
  if(!id.startsWith('hair'))applyFacial(look,d)
  else applyScalp(look,d,id)
}
export function migrateGroom(look,preset=false){
  const design=look.clayDesign,d={...defaults,...design}
  const edited=list=>list.some(c=>d[c.id]!==c.default)
  if(design.nativeScalp?preset:edited(scalp))applyScalp(look,d)
  if(design.nativeFacialHair?preset:edited(facial))applyFacial(look,d)
}
// Portable designs carry only resolved controls, never a wig or its strand data.
export function portableGroom(look){
  return {...look.clayDesign,...groomValues(look),nativeScalp:0,nativeFacialHair:0}
}
export function restoreGroom(look,base){
  const d=look.clayDesign,b=base.clayDesign
  const restore=key=>{
    if(base[key]===undefined)delete look[key]
    else look[key]=structuredClone(base[key])
  }
  if(d.nativeScalp||b?.nativeScalp){
    if(!look.sculptGroom&&!base.sculptGroom&&!protect(look.groom)&&!protect(base.groom)){
      for(const key of ['hair','hairColor','groom'])restore(key)
    }
    restore('sculptGroom');restore('showHair')
    d.nativeScalp=b?.nativeScalp??0
  }
  if(d.nativeFacialHair||b?.nativeFacialHair){
    restore('facialHair');d.nativeFacialHair=b?.nativeFacialHair??0
  }
}

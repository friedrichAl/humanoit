import {skinControls,skinDefaults} from '../skin/parameters.js'

// Legacy sliders use signed sculpt offsets. Zero is the Studio default,
// not necessarily halfway along the native slider. Texture is centred at 1.
const offsets={roughness:'skinRoughness',texture:'skinTexture',blush:'skinFlush',wrinkles:'skinLines',bags:'skinEye',freckles:'skinFreckles'}
const extra=['skinMelanin','skinPheo','skinEpidermis','skinWarmth','skinOlive','skinSaturation','skinBlood','skinOxygen',
  'skinMottle','skinSun','skinGrain','skinFreckleSize','skinFreckleDark']
export const complexionGroup={label:'Complexion',controls:skinControls.filter(c=>extra.includes(c.id))}
const fields={...offsets,...Object.fromEntries(extra.map(k=>[k,k]))}
const flag=id=>'linked.'+id
export const skinFlags=Object.keys(fields).map(flag)
export const skinControl=id=>Object.hasOwn(fields,id)
const center=id=>id==='texture'?1:0
function encode(id,v){
  if(id==='freckles')return v*100
  if(!offsets[id])return v
  const zero=skinDefaults[fields[id]],delta=v-center(id)
  return zero+delta*(delta<0?zero:100-zero)
}
function decode(id,v){
  if(id==='freckles')return v/100
  if(!offsets[id])return v
  const zero=skinDefaults[fields[id]]
  return Math.round((center(id)+(v-zero)/(v<zero?zero:100-zero))*1e12)/1e12
}
export function skinOffsets(look){
  const out={}
  for(const [id,key] of Object.entries(fields))if(look.clayDesign?.[flag(id)]===1){
    out[id]=decode(id,look[key]??skinDefaults[key])
  }
  return out
}
export function editSkin(look,id,value){
  look[fields[id]]=encode(id,value)
  look.clayDesign[flag(id)]=1
  delete look.clayDesign[id]
}
export function migrateSkin(look,defaults,preset){
  const d=look.clayDesign
  for(const id of Object.keys(fields)){
    if(d[flag(id)]?preset:d[id]!==defaults[id])editSkin(look,id,d[id])
  }
}
// Do not make a parked Human finish visible just by loading a Clay face.
// Native inspector edits (including finish presets) opt in changed fields.
export function changeSkin(look,change){
  const before={...look}
  change(look)
  for(const [id,key] of Object.entries(fields)){
    if((before[key]??skinDefaults[key])===(look[key]??skinDefaults[key]))continue
    look.clayDesign[flag(id)]=1
    delete look.clayDesign[id]
  }
}
export function restoreSkin(look,base,controls){
  for(const {id} of controls){
    if(!skinControl(id))continue
    const linked=base.clayDesign?.[flag(id)]??0
    if(!linked&&!look.clayDesign[flag(id)])continue
    look.clayDesign[flag(id)]=linked
    const key=fields[id]
    if(base[key]==null)delete look[key]
    else look[key]=base[key]
  }
}
export function copySkinFinish(look,source){
  for(const [id,key] of Object.entries(fields))if(source.clayDesign?.[flag(id)])look[key]=source[key]??skinDefaults[key]
}

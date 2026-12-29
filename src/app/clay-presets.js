import {copyV15} from './clay-controls.js'
import {migrateGroom,groomValues} from './clay-groom.js'
import {copySkinFinish,migrateSkin,skinOffsets} from './clay-skin.js'
import {copyMouthPaint,migrateMouth,mouthValues} from './clay-mouth.js'
import {copyOrbit,migrateOrbit,orbitValues} from './clay-orbit.js'
import {restorePupil,pupilOffsets,setPupil} from './clay-pupils.js'
import {readGaze,setGaze} from './gaze-state.js'
import {Color} from 'three'
import {lashTypes,lashSettings,dentalSettings} from '../portrait/head-properties.js'
import {teethControls} from '../head/catalog.js'
import {crownControls,smileControls} from '../head/dental-identity.js'
import {designValues} from './clay-design.js'
import {isClayV2} from './clay-guard.js'

const oldStyles={sparse:'ShortSparse',natural:'default',full:'ShortThin',swept:'LongSlightCurl',doll:'LongCurl',dramatic:'LongThickCurl'}
const oldFields={UpperLength:'lashUpper',LowerLength:'lashLower',FibreWidth:'lashThickness',Curl:'lashCurl',Fan:'lashSweep',
  Clumping:'lashClumping',Melanin:'lashMelanin',Redness:'lashRedness',Roughness:'lashRoughness'}

// The old “overbite” moved the arches in depth, i.e. native overjet.
const oldTeeth={length:'toothLength',spacing:'toothSpacing',canine:'toothCanine',upperShift:'upperShift',
  lowerShift:'lowerShift',overjet:'toothBite',wear:'toothWear'}
const oldSmile={gumExposure:'gumExposure',balance:'lowerShow',width:'smileWidth',curve:'smileLift',
  asymmetry:'smileAsymmetry',thinning:'smileThin',cheeks:'smileCheek'}
const dentalFields=[...teethControls,...crownControls,{id:'variant',min:1,max:8,step:1}]

function migrateDental(s,source,preset){
  // Old projects serialized every default. Don't overwrite Human edits with
  // untouched Clay sliders. Explicit browser presets may restore zeroes.
  for(const [key,controls,map] of [['teeth',teethControls,oldTeeth],['smileStyle',smileControls,oldSmile]]){
    const patch={}
    for(const {id,min,max} of controls){
      if(!map[id])continue
      const value=source[map[id]]
      if(!Number.isFinite(value)||!preset&&value===0)continue
      patch[id]=Math.max(min,Math.min(max,value))
    }
    if(Object.keys(patch).length)s.head[key]={...s.head[key],...patch}
  }
  for(const [key,old,base] of [['TeethColor','toothColor','#fff2d9'],['GumColor','gumColor','#bf6461']]){
    const hex=source[old]
    if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))continue
    const original=hex.toLowerCase()===base
    if(original&&!preset)continue
    const color=original?[1,1,1,1]:[...new Color(hex).toArray(),1]
    s.look.creatorDental=dentalSettings({...s.look.creatorDental,[key]:color})
  }
}

// Normalize once: designValues drops the obsolete keys on output.
export function applyClayDesign(s,source,preset=false){
  const design=s.look.clayDesign=designValues(source)
  if(!source)return
  if(!isClayV2(s.look)){
    // Keep only recognized legacy values until Clay is first activated.
    for(const key of [...Object.values(oldTeeth),...Object.values(oldSmile),'gazeX','gazeY']){
      if(Number.isFinite(source[key])&&source[key]!==0)design[key]=source[key]
    }
    for(const key of ['toothColor','gumColor']){
      if(typeof source[key]==='string'&&/^#[0-9a-f]{6}$/i.test(source[key]))design[key]=source[key]
    }
  }else{
    for(const side of ['L','R']){
      const key='eyePupil.'+side
      const linked=design['nativePupil.'+side]
      if(linked?preset:design[key]!==0)setPupil(s,side,design[key])
    }
    const defaults=designValues()
    migrateOrbit(s,defaults,preset)
    migrateMouth(s,defaults,preset)
    migrateSkin(s.look,defaults,preset)
    migrateGroom(s.look,preset)
    migrateDental(s,source,preset)
    const {gazeX:x,gazeY:y}=source
    if((Number.isFinite(x)&&x!==0)||(Number.isFinite(y)&&y!==0)||preset&&(x===0||y===0)){
      const limit=v=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0
      setGaze(s.head,-limit(x),limit(y))
    }
  }
  if(!Object.hasOwn(source,'lashStyle'))return
  // Keep legacy lashes dormant until the user activates Clay. Do not
  // consume the disabled marker or overwrite the Human material here.
  if(!isClayV2(s.look)){
    design.lashStyle=Object.hasOwn(oldStyles,source.lashStyle)?source.lashStyle:'natural'
    if(typeof source.lashColor==='string'&&/^#[0-9a-f]{6}$/i.test(source.lashColor))design.lashColor=source.lashColor
    for(const key of Object.values(oldFields))if(Number.isFinite(source[key]))design[key]=source[key]
    return
  }
  const off=design.detailLashes===0
  if(off)design.detailLashes=1
  if(off){s.head.lashes='none';return}
  s.head.lashes=Object.hasOwn(oldStyles,source.lashStyle)?oldStyles[source.lashStyle]:'default'
  const color=typeof source.lashColor==='string'&&/^#[0-9a-f]{6}$/i.test(source.lashColor)?source.lashColor:'#392018'
  const settings={Melanin:0,Redness:0,Roughness:.62,DyeColor:[...new Color(color).toArray(),1]}
  for(const [key,old] of Object.entries(oldFields)){
    const value=source[old]
    if(Number.isFinite(value))settings[key]=Math.max(0,Math.min(1,value))
  }
  s.look.creatorLashes=lashSettings(settings)
}

// A local preset stores dental identity, not the temporary inspection jaw.
function fields(source,controls){
  if(source!==undefined&&(!source||typeof source!=='object'||Array.isArray(source)))throw Error('Invalid dental identity')
  const values={}
  for(const {id,min,max,step} of controls){
    const v=source?.[id]
    if(v===undefined)continue
    if(!Number.isFinite(v)||v<min||v>max||step===1&&!Number.isInteger(v))throw Error('Invalid dental setting · '+id)
    values[id]=v
  }
  return values
}
export function clayPreset(s){
  return {design:{...designValues(s.look.clayDesign),...pupilOffsets(s.look),...orbitValues(s.look,s.head.values),...mouthValues(s.look,s.head.values),...skinOffsets(s.look),...groomValues(s.look)},gaze:readGaze(s.head),lashes:s.head.lashes??'default',creatorLashes:lashSettings(s.look.creatorLashes),
    teeth:fields(s.head.teeth,dentalFields),smileStyle:fields(s.head.smileStyle,smileControls),creatorDental:dentalSettings(s.look.creatorDental)}
}
export function applyClayPreset(s,preset){
  // Some presets have native lashes but still store teeth inside design.
  const next={preset:s.preset,head:{...s.head},look:{...s.look}}
  if(s.head.values)next.head.values={...s.head.values}
  if(s.head.expression&&typeof s.head.expression==='object')next.head.expression={...s.head.expression}
  if(s.head.rawExpression)next.head.rawExpression={...s.head.rawExpression}
  applyClayDesign(next,preset.design,true)
  if(preset.gaze!=null){
    const {lookX,lookY}=preset.gaze
    if(![lookX,lookY].every(v=>Number.isFinite(v)&&Math.abs(v)<=1))throw Error('Invalid gaze')
    setGaze(next.head,lookX,lookY)
  }
  if(preset.lashes!=null){
    if(preset.lashes!=='default'&&!lashTypes.includes(preset.lashes))throw Error('Invalid eyelash shape')
    next.look.creatorLashes=lashSettings(preset.creatorLashes)
    next.head.lashes=preset.lashes
  }
  if(preset.teeth!=null){
    next.head.teeth=fields(preset.teeth,dentalFields)
    if(s.head.teeth?.jawOpen!=null)next.head.teeth.jawOpen=s.head.teeth.jawOpen
    next.head.smileStyle=fields(preset.smileStyle,smileControls)
    next.look.creatorDental=dentalSettings(preset.creatorDental)
  }
  Object.assign(s.head,next.head)
  Object.assign(s.look,next.look)
}

// The head has already been copied, but its linked materials live on look.
// Preserve the recipient's expression (including gaze) and unrelated eye fields.
export function copyClayAppearance(state,source){
  copyV15(state.look,{...source.look,clayControls:undefined})
  if(!state.look.clayDesign)return
  migrateGroom(state.look)
  copyOrbit(state,source)
  for(const side of ['L','R'])restorePupil(state,source,side)
  copyMouthPaint(state,source)
  copySkinFinish(state.look,source.look)
  for(const key of ['creatorLashes','creatorDental']){
    if(source.look[key]==null)delete state.look[key]
    else state.look[key]=structuredClone(source.look[key])
  }
}

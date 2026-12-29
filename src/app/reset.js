import {restoreGroom} from './clay-groom.js'
import {restoreSkin} from './clay-skin.js'
import {restoreMouth} from './clay-mouth.js'
import {restoreOrbit} from './clay-orbit.js'
import {restorePupil} from './clay-pupils.js'
import {restoreGaze} from './gaze-state.js'
import {inspectorGroups} from '../skin/parameters.js'
import {designValues,shapeGroups,makeupGroup,clayEyeFields} from './clay-design.js'
import {restoreClayPose} from './clay-expression.js'
import {clayValues} from './clay-controls.js'
import {hairGroups} from './clay-hair-fields.js'
import {beardGroups} from './clay-beard-fields.js'
import {detailGroups} from './clay-detail-fields.js'
import {lashGroups} from './clay-lash-fields.js'
import {toothGroups} from './clay-tooth-fields.js'
import {isClayV2} from './clay-guard.js'
import {localLights} from '../studio/rig-light.js'
import {creatorOn,skinFor} from '../skin/creator.js'
import {fidelityKeys} from '../portrait/fidelity-settings.js'
import {posedSlots} from '../skin/posed-settings.js'
import {gazeKey} from '../posing/gaze-target.js'
import {eyeKeys} from '../portrait/eye-settings.js'
import {beardKeys,appearanceControls} from '../portrait/complexion.js'
import {accents} from '../portrait/accents.js'
import {ocularControls} from '../head/ocular.js'
import {materialFiles} from '../studio/material-slots.js'
import {textureSlots} from '../studio/overrides.js'
import {responseDefaults} from '../extremities/foot-response.js'
import {digitControls} from '../extremities/index.js'

// Undo entries share this object within a project. Saving advances the reset
// point even for entries made before Save. Opening another project starts a new one.
export function resetPoint(state,record){
  const copy=structuredClone(state)
  delete copy.viewpoint
  return {state:copy,id:record?.id,updated:record?.updated}
}

export function restoreKeys(target,source,keys){
  for(const key of keys){
    if(source&&Object.hasOwn(source,key))target[key]=structuredClone(source[key])
    else delete target[key]
  }
}

// An absent bend is free to relax. Only write a local zero when it's an
// explicit lock or needed to override an existing shared bend.
export function copyDigitValue(digits,to,source,from,id){
  const value=source[from][id]??source[id]
  if(value==null&&digits[id]==null)delete digits[to][id]
  else digits[to][id]=value??responseDefaults[id]??0
}

export function restoreNailPolish(s,base,nail='Toenail'){
  if(creatorOn(s.look)){
    restoreKeys(s.look.creatorSkin.Skin,skinFor(base.look,base.preset).Skin,[nail+'TintColor',nail+'TintIntensity'])
  }else restoreKeys(s.look,base.look,['nailColor','nailTint'])
}

const hair=['hair','showHair','hairColor','groom','sculptGroom','facialHair']
const brows=['browColor','browDensity','browFill','browLength','browSoftness']
const lashes=['creatorLashes']
const facialHair=[...brows,...lashes,...beardKeys,...fidelityKeys.filter(k=>!k.startsWith('skinMotion'))]
const lips=['lipMap',...[...appearanceControls,...accents].filter(c=>c.group==='Lips').map(c=>c.id)]
const fabric=['tailored','seamTension']
const clothing=['clothing','style','top','trim','shorts','stockings','stockTop','skirt','skirtLength','outer','outerFit','bottom','bottomFit','bottomLength','head','scarfColor','details']
const sizes={Hands:['hands'],Feet:['length','feet','instep','ankles']}

const eyePages={
  Iris:['iris','irisSplit','irisColor','irisSize','eyePupil'],
  Optics:['sclera','eyeGlint','eyeGlintSize','eyeGloss'],
  Shape:['eyeSize','eyeAperture','eyeUpper','eyeLower','eyeTilt','eyeSpacing','eyeHeight','eyeDepth'],
  Motion:['gazeCamera']
}
eyePages.Presets=[...eyePages.Iris,...eyePages.Optics,'eyeAperture']
function restoreClay(s,base,tab,sub){
  const look=s.look,point=base.look
  const groups=list=>list.flatMap(g=>g.controls)
  const group=name=>shapeGroups.find(g=>g.label===name).controls
  let fields=[]
  if(tab==='Eyes'&&sub==='Motion')restoreGaze(s.head??={},base.head)
  if(tab==='Eyes')fields=clayEyeFields.filter(c=>!eyePages[sub]||eyePages[sub].includes(c.id))
  if(tab==='Face'&&sub==='Shape')fields=[...groups(shapeGroups),...clayEyeFields.filter(c=>['irisSplit','irisColor'].includes(c.id))]
  if(tab==='Face'&&sub==='Features'){
    fields=groups([...toothGroups,...lashGroups])
    restoreKeys(look,point,['creatorDental'])
    if(s.head||base.head)restoreKeys(s.head??={},base.head,['teeth','smileStyle'])
  }
  if(tab==='Face'&&sub==='Expression'||tab==='Eyes'&&sub==='Motion'){
    restoreClayPose(s,base,tab==='Eyes')
    if(look.clayControls){
      const saved=clayValues()
      restoreKeys(look.clayControls,saved,Object.keys(saved).filter(k=>tab==='Face'||/^(Blink|Squint)\./.test(k)))
    }
  }
  if(tab==='Hair')fields=sub==='Hairstyle'?groups([...hairGroups,...beardGroups]):[...group('Eyebrows'),...groups(lashGroups)]
  if(tab==='Hair'&&sub==='Brows & lashes'||tab==='Face'&&sub==='Features'){
    restoreKeys(look,point,lashes)
    if(s.head||base.head)restoreKeys(s.head??={},base.head,['lashes'])
  }
  if(tab==='Style'){
    if(sub==='Makeup')fields=[...makeupGroup.controls,...group('Skin').filter(c=>c.id==='blush'),...groups(detailGroups)]
    if(sub==='Materials'||sub==='Skin')fields=[...group('Skin'),...group('Complexion')]
    if(sub==='Skin')restoreKeys(look,point,['skin','skinLibrary',...groups(inspectorGroups(true,true).filter(g=>!g.fidelity)).map(c=>c.id)])
    if(sub==='Materials')for(const nail of ['Fingernail','Toenail'])restoreNailPolish(s,base,nail)
    if(sub==='Textures'){
      fields=group('Skin').filter(c=>c.id==='texture')
      restoreKeys(s.attachments,base.attachments,textureSlots.filter(k=>!k.startsWith('mapFace')))
      const keys=new Set([...Object.keys(look),...Object.keys(point)])
      restoreKeys(look,point,['textureOverrides','textureDirectX',...[...keys].filter(k=>/^map(?!Face).*Strength$/.test(k))])
    }
    if(sub==='Scene')restoreKeys(look,point,['light','lightAngle','keyElevation','exposure','keyPower','keyShadow','keyWarmth','fillPower','edgePower','ambientPower','floor',...localLights.flatMap(l=>[l.color,...l.controls.map(c=>c.id)])])
  }
  if(fields.some(c=>c.id==='eyePupil')){
    look.clayDesign??=designValues()
    for(const side of ['L','R'])restorePupil(s,base,side)
  }
  if(fields.length){
    look.clayDesign??=designValues()
    restoreOrbit(s,base,fields)
    restoreMouth(s,base,fields)
    restoreSkin(look,point,fields)
    if(fields.some(c=>c.id==='hairStyle'))restoreGroom(look,point)
    restoreKeys(look.clayDesign,designValues(point.clayDesign),fields.flatMap(c=>c.paired?[c.id+'.L',c.id+'.R']:[c.id]))
  }
  return s
}

// Work on a fresh snapshot. Neither the saved project nor another tab's
// attachments should change when resetting an inspector.
export function restoreTab(s,base,tab,sub,head){
  if(isClayV2(s.look)&&['Eyes','Face','Style','Hair'].includes(tab))return restoreClay(s,base,tab,sub)
  if(tab==='Body'){
    // An automatic target can have the same numeric value as an artist pin.
    // Restore its provenance too, including the absence of estimates in older saves.
    restoreKeys(s,base,['preset','scale','globalScale','detail','targets','fitTargets','custom','clean','ranges','blend','layers','solved','parametric','bodyDelta','prior','sourceRaw'])
    restoreKeys(s.attachments,base.attachments,['body'])
    restoreKeys(s.look,base.look,fabric)
  }
  if(tab==='Hands'||tab==='Feet'){
    const ids=digitControls.filter(c=>c.area===tab).map(c=>c.id)
    restoreKeys(s.digits,base.digits,ids)
    for(const side of ['left','right'])restoreKeys(s.digits[side],base.digits[side],ids)
    restoreKeys(s.detail,base.detail,sizes[tab])
    if(tab==='Hands'){
      restoreNailPolish(s,base,'Fingernail')
      restoreKeys(s.look,base.look,['handDetail'])
    }
    if(tab==='Feet'){
      restoreNailPolish(s,base)
      restoreKeys(s.look,base.look,['footDetail'])
      for(const side of ['left','right'])restoreKeys(s.digits[side],base.digits[side],['relax'])
    }
  }
  if(tab==='Eyes'){
    restoreKeys(s.look,base.look,[...eyeKeys,...lashes])
    const gaze=Object.keys({...s.head.rawExpression,...base.head.rawExpression}).filter(id=>gazeKey(id))
    if(gaze.length)restoreKeys(s.head.rawExpression??={},base.head.rawExpression,gaze)
    for(const [field,controls] of [['values',head.controls],['expression',head.expressions]])
      restoreKeys(s.head[field],base.head[field],controls.filter(c=>c.group==='Eyes').map(c=>c.id))
    for(const side of ['left','right']){
      const anatomy=s.head.anatomy??={}
      restoreKeys(anatomy[side]??={},base.head.anatomy?.[side],ocularControls.map(c=>c.id))
    }
    restoreKeys(s.head,base.head,['lashes'])
  }
  if(tab==='Face'){
    restoreKeys(s,base,['head'])
    restoreKeys(s.look,base.look,['animeFace','clayFace','clayV15','clayControls','clayDesign','creatorDental',...lashes,...lips])
    restoreKeys(s.attachments,base.attachments,['face','faceReferenceFront','faceReferenceLeft','faceReferenceRight'])
  }
  if(tab==='Dynamics')restoreKeys(s,base,['dynamics'])
  if(tab==='Pose')restoreKeys(s,base,['pose','angles','translations','poseOffsets','poseGround','fittedArms','keepRootHeight','footContact','amount','correctives'])
  if(tab==='Hair'){
    if(sub==='Brows & lashes'){
      restoreKeys(s.look,base.look,facialHair)
      restoreKeys(s.head,base.head,['lashes'])
    }else{
      restoreKeys(s.look,base.look,hair)
      restoreKeys(s.attachments,base.attachments,['groom'])
    }
  }
  if(tab==='Clothing'){
    restoreKeys(s,base,['wardrobe'])
    restoreKeys(s.look,base.look,clothing)
    restoreKeys(s.attachments,base.attachments,['head','bottom','outer'])
    return s
  }
  if(tab==='Style'){
    // Viewport and reference preferences have their own controls. Resetting
    // materials or scene lights must not reapply a starter's renderer.
    const keep=new Set([...eyeKeys,...hair,...facialHair,'animeFace','clayFace','clayV15','clayControls','clayDesign','creatorDental',...fabric,...clothing,
      'shade','renderStyle','pipelineSettings','drawingFit','calibrateDrawings','sideArmPose'])
    const keys=new Set([...Object.keys(s.look),...Object.keys(base.look)])
    restoreKeys(s.look,base.look,[...keys].filter(k=>!keep.has(k)))
    restoreKeys(s.attachments,base.attachments,[...textureSlots,...materialFiles,...posedSlots])
  }
  return s
}

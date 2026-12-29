import {portableGroom} from './clay-groom.js'
import {expressions} from '../head/catalog.js'
import {designValues} from './clay-design.js'
export const articulation=expressions.filter(c=>['purse','funnel','lipContact','stretch','upperLip','lowerLip','puff','jawShift','jawFwd'].includes(c.id))
// Sculpt-space controls for rendering and backwards-compatible local poses.
export const clayControls=[
  ['Blink.L','Blink left'],['Blink.R','Blink right'],
  ['BrowLift.L','Brow lift left'],['BrowLift.R','Brow lift right'],
  ['BrowTilt.L','Brow tilt left'],['BrowTilt.R','Brow tilt right'],
  ['JawOpen','Jaw open'],['Smile','Smile'],['Frown','Frown'],
  ['Corner.L','Mouth corner left'],['Corner.R','Mouth corner right'],
  ['Squint.L','Squint left'],['Squint.R','Squint right']
].map(([id,label])=>({id,label,min:/^(Brow|Corner)/.test(id)?-1:0,max:1,step:.01}))

export const expressionExtras=expressions.filter(c=>['widen','cheekRaise'].includes(c.id))
clayControls.push(...expressionExtras,...articulation)

export function clayValues(source){
  return Object.fromEntries(clayControls.map(({id,min,max})=>{
    const v=source?.[id]
    return [id,Number.isFinite(v)?Math.max(min,Math.min(max,v)):0]
  }))
}

// Keep parked sliders when toggling rigs, but never transfer them with a
// different face identity or treat a lone v1.5 flag as an active clay face.
export function copyV15(target,source){
  if(source?.clayFace===true&&source.clayV15===true){
    target.clayV15=true
    target.clayDesign=designValues(portableGroom(source))
    if(source.clayControls)target.clayControls=clayValues(source.clayControls)
    else delete target.clayControls
  }else{
    delete target.clayV15
    delete target.clayControls
    delete target.clayDesign
  }
}

// Inspection is a viewport overlay, never part of a recipe or undo entry.
export function clayDentalLook(look,mode,jaw=.72){
  if(!mode||!look.clayFace||!look.clayV15)return look
  const pose=mode==='inspect'?{JawOpen:jaw}:mode==='smile'?{Smile:1,JawOpen:.58,Frown:0}:
    {Smile:1,JawOpen:1,Frown:0,'Squint.L':.6,'Squint.R':.6}
  for(const {id} of articulation)pose[id]=0
  if(mode!=='inspect')Object.assign(pose,{'Corner.L':0,'Corner.R':0})
  return {...look,clayOverlay:pose,clayControls:{...look.clayControls,...pose}}
}

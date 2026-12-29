import {visibleGroom} from '../app/clay-groom.js'
import {skinOffsets} from '../app/clay-skin.js'
import {mouthValues} from '../app/clay-mouth.js'
import {orbitValues} from '../app/clay-orbit.js'
import {pupilOffsets} from '../app/clay-pupils.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clayAttachment} from './clay.js'
import {bindDesign} from './clay-shape.js'
import {clayPose,clayGaze} from '../app/clay-expression.js'
import {clayValues} from '../app/clay-controls.js'

let pending,template
export function v15Available(){return !!template}
export function loadV15(){
  if(globalThis.location?.hostname!=='127.0.0.1')return null
  return pending??=readHead().catch(error=>{console.warn('Female v1.5 unavailable:',error);return null})
}
async function readHead(){
  const response=await fetch('/__private/v15.glb',{signal:AbortSignal.timeout(15000)})
  if(!response.ok||response.headers.get('content-type')!=='model/gltf-binary')throw Error('Local v1.5 GLB missing')
  const {scene}=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'')
  scene.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
  bindV15(scene)({})
  return template=scene
}

// Bind once per clone. GLTFLoader retains the unsanitized node name in userData.
export function bindV15(root,editable=false){
  const nodes=new Map()
  root.traverse(o=>nodes.set(o.userData.name||o.name,o))
  function mesh(name){
    const o=nodes.get(name)
    if(!o?.isMesh)throw Error(`Missing v1.5 mesh ${name}`)
    return o
  }
  function morph(o,key){
    const i=o.morphTargetDictionary?.[key]
    if(!Number.isInteger(i)||!Number.isFinite(o.morphTargetInfluences?.[i]))throw Error(`Missing v1.5 target ${key}`)
    return weight=>{o.morphTargetInfluences[i]=weight}
  }
  const design=editable?bindDesign(root,mesh):null
  const jaw=morph(mesh('Skull'),'JawOpen')
  const sides=['L','R'].map(side=>{
    const upper=mesh('Eyelid.'+side),lower=mesh('LowerLid.'+side),brow=mesh('Eyebrow.'+side)
    const grid=[]
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)if(u||v)
      grid.push({u,v,set:morph(brow,`Lift ${u} tilt ${v}`)})
    return (values,identity,gaze)=>{
      const blink=values['Blink.'+side],brow=values['BrowLift.'+side],angle=values['BrowTilt.'+side]
      // Secondary movement yields to explicit brow posing on each side.
      const joy=Math.max(0,Math.min(1,values.Smile-values.Frown+values['Corner.'+side]))
      const lift=brow+(1-Math.abs(brow))*.22*joy
      const tilt=angle+(1-Math.abs(angle))*(.58*Math.max(0,-brow)+.12*joy)
      const squint=values['Squint.'+side]*(1-blink)
      // Resting contours yield to a full blink so both rims still meet.
      const rest=id=>Math.min(1,Math.max(0,Number(identity?.[id+'.'+side])||0))*(1-blink)
      // A downward glance carries the upper rim with it. Fade out before
      // closure so gaze cannot split the seam or compound a resting squint.
      const vertical=identity?.gazeCamera?0:Math.max(-1,Math.min(1,gaze?.lookY||0))
      const track=(1-blink)*(1-values['Squint.'+side])
      const drop=Math.max(rest('eyeUpper'),-.42*vertical*track)
      const rise=Math.max(rest('eyeLower'),.28*vertical*track,(.45*values.cheekRaise+.32*joy)*track)
      upper.rotation.x=Math.acos(1-1.24*blink-.22*squint-.52*drop)
      lower.rotation.x=-Math.acos(1-.76*blink-.48*squint-.24*rise)
      const scale=v=>.79+.21*Math.min(1,14*(blink+squint+v))
      // Unadorned lids retract into the sculpt. With fibres attached, keep
      // the actual cut edge exposed even at rest, then close on the same seam.
      for(const [lid,v,sign] of [[upper,drop,1],[lower,rise,-1]]){
        const groomed=lid.children.some(child=>child.name===(sign>0?'Upper lashes':'Lower lashes'))
        lid.scale.setScalar(groomed?1:scale(v))
        if(groomed){
          const angle=sign*lid.rotation.x
          lid.rotation.x=sign*(angle+(.56-.18*values.widen*track)*Math.max(0,1-angle/1.2)**2)
        }
      }
      for(const {u,v,set} of grid)set(Math.max(0,1-Math.abs(lift-u))*Math.max(0,1-Math.abs(tilt-v)))
    }
  })
  const applyFace=(controls,identity,groom,native)=>{
    const values=clayValues(controls)
    // Open the authored cavity rather than pulling the two seam edges
    // apart over a closed interior. This is display-only, not a jaw edit.
    values.JawOpen+=(1-values.JawOpen)*(.21*values.upperLip+.21*values.lowerLip+.14*values.funnel)
    design?.update(identity,values,groom,native)
    jaw(values.JawOpen)
    for(const apply of sides)apply(values,identity,native?.gaze)
  }
  applyFace.dispose=()=>design?.dispose()
  return applyFace
}

export function v15Attachment(body,model){
  // Convert unit-height sculpt to the shared collar frame: crown +.262,
  // head joint at 26% height, centered over the baked neck stub (z=-.074).
  const frame=new T.Group(),scale=.262/.74,head=model.clone()
  head.scale.setScalar(scale);head.position.set(0,-.26*scale,.074*scale)
  frame.add(head)
  const rig=clayAttachment(body,frame),apply=bindV15(rig.group.children[0],true),pose=rig.update,dispose=rig.dispose
  rig.group.name='Female v1.5 attachment'
  rig.update=(m,look)=>{
    const d=look.clayDesign
    // Resolve at draw time. Unlinking restores the authored color, and
    // transferring a linked face follows the destination body, not the donor.
    const identity={...d,...pupilOffsets(look),...orbitValues(look,m.head?.shapeValues),...mouthValues(look,m.head?.shapeValues),...skinOffsets(look),...visibleGroom(look)}
    if(d?.skinSource==='body')identity.skin=look.skin
    const expression=m.head?clayPose(m.head):look.clayControls
    apply({...expression,...look.clayOverlay},identity,
      {style:m.head?.lashStyle,settings:look.creatorLashes},
      {gaze:clayGaze(m.head),teeth:m.head?.dentition,material:look.creatorDental,smileStyle:m.head?.smileStyle})
    pose(m,look)
  }
  rig.dispose=()=>{apply.dispose();dispose()}
  return rig
}

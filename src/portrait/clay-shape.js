import {bindTeeth} from './clay-teeth.js'
import {bindHair} from './clay-hair.js'
import {bindBeard} from './clay-beard.js'
import {bindDetails} from './clay-details.js'
import * as T from 'three'
import {effectiveDesign} from '../app/clay-design.js'
import {bindPaint} from './clay-paint.js'

// Measurements in the unit-height ClayHead frame, before attachment scaling.
// White, pupils, nose, ears and lips are baked into a single UV-mapped skull.
const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
const fall=(x,inner,outer)=>1-ramp(inner,outer,Math.abs(x))
const base=effectiveDesign()
const geometryKeys=Object.keys(base).filter(k=>typeof base[k]==='number'&&/^(head|eye(Size|Spacing|Height|Depth|Tilt|Aperture)|ear|brow|nose|mouth|smile|ridge|hollow|sag|bags)/.test(k))
const browRidge=(u,y)=>fall(u-.11,.055,.137)*fall(y-.735,.024,.098)
function editable(mesh){
  const source=mesh.geometry, geo=mesh.geometry=source.clone()
  const {position,normal}=geo.attributes
  return {dispose:()=>geo.dispose(),reshape(fn){
    const rest=source.attributes.position.array
    if(fn){
      for(let i=0;i<rest.length;i+=3)fn(position.array,i,rest[i],rest[i+1],rest[i+2])
      geo.computeVertexNormals()
    }else{
      position.array.set(rest);normal.array.set(source.attributes.normal.array);normal.needsUpdate=true
    }
    position.needsUpdate=true
    geo.computeBoundingBox();geo.computeBoundingSphere()
  }}
}
function bindSide(mesh,side){
  const sign=side==='L'?1:-1, upper=mesh('Eyelid.'+side),lower=mesh('LowerLid.'+side)
  const center=upper.position.clone(), pivot=new T.Group(), brow=editable(mesh('Eyebrow.'+side))
  upper.parent.add(pivot);pivot.position.copy(center)
  for(const lid of [upper,lower]){pivot.add(lid);lid.position.sub(center)}
  return {dispose:brow.dispose,update(d,sx,sy,sz){
    const get=id=>d[id+'.'+side]
    const size=1+.17*get('eyeSize'),angle=sign*.22*get('eyeTilt')
    const dx=sign*.024*get('eyeSpacing'),dy=.031*get('eyeHeight'),dz=.019*get('eyeDepth')
    const c=Math.cos(angle),s=Math.sin(angle),aperture=1+.32*(get('eyeAperture')??0)
    pivot.position.set((center.x+dx)*sx,.2+(center.y+dy-.2)*sy,(center.z+dz)*sz)
    pivot.rotation.z=angle;pivot.scale.set(size*sx,size*aperture*sy,size*sz)
    const length=get('browLength'),thick=get('browThickness'),arch=get('browArch'),tilt=get('browTilt')
    const bx=sign*.026*get('browSpacing'),by=.038*get('browHeight')
    const taper=get('browTaper'),depth=get('browDepth')
    brow.reshape(length||thick||arch||tilt||bx||by||taper||depth||sx!==1||sy!==1||sz!==1||d.headForehead||d.ridge?(a,i,x,y,z)=>{
      const u=(sign*x-.112)/.074,move=.017*u*length+sign*bx
      const tail=ramp(-.55,1,u)*taper
      a[i]=(x+sign*move)*sx
      a[i+1]=.2+(y-.2+by+(y-.745)*(.34*thick-.45*tail)+.021*arch*(.5-u*u)+.024*tilt*u)*sy
      a[i+2]=(z+.012*depth+.021*d.ridge*browRidge(Math.abs(x),y)-.36*move-.25*by+.027*d.headForehead*ramp(.68,.84,y))*sz
    }:null)
    return {sign,center,dx,dy,dz,c,s,size,aperture,earScale:.18*get('earSize'),earX:.023*get('earSpacing'),
      earY:.043*get('earHeight'),earZ:.038*get('earDepth'),earAngle:.32*get('earTilt')}
  }}
}

export function bindDesign(root,mesh){
  const skull=editable(mesh('Skull')),sides=['L','R'].map(side=>bindSide(mesh,side)),paint=bindPaint(root)
  const parts=[bindDetails,bindHair,bindBeard].map(bind=>bind(mesh('Skull')))
  const teeth=bindTeeth(mesh('Skull'))
  const face=mesh('Skull'),jawDelta=face.geometry.morphAttributes.position?.[face.morphTargetDictionary.JawOpen]?.array
  let previous='',lastShape='',reshape
  function update(source,expression,groom,native){
    const style=native?.smileStyle??{}
    // Preserve the symmetric response of old projects. Corner offsets fade
    // out at the centreline via the existing lip ramp.
    const curve=expression.Smile-expression.Frown
    const bend=side=>Math.max(-1,Math.min(1,curve+expression['Corner.'+side]))
    const bendL=bend('L'),bendR=bend('R')
    const key=JSON.stringify([source,expression,groom,native])
    if(previous===key)return
    const d=effectiveDesign(source)
    paint.update(d,native?.gaze,expression.JawOpen)
    const shape=geometryKeys.filter(k=>d[k]!==base[k])
    const {purse,funnel,stretch,upperLip,lowerLip,puff,jawShift,jawFwd,lipContact,JawOpen}=expression
    // Taper the opening toward both corners instead of pinching the middle
    // and reopening the ends. Closure follows the actual jaw displacement.
    const contact=JawOpen*Math.max(.91*lipContact,funnel,.75*purse)
    const lift=(bend,side)=>Math.min(1,expression.cheekRaise+.65*Math.max(0,bend)+.3*expression['Squint.'+side])
    const liftL=lift(bendL,'L'),liftR=lift(bendR,'R')
    const motion=[liftL,liftR,expression.widen,purse,funnel,stretch,upperLip,lowerLip,puff,jawShift,jawFwd,contact]
    const shapeKey=JSON.stringify([motion,bendL,bendR,expression.Smile,style,...shape.map(k=>[k,d[k]])])
    if(shapeKey!==lastShape){
      const sx=1+.13*d.headWidth,sy=1+.115*d.headHeight,sz=1+.12*d.headDepth
      const eyeShape=expression.widen?{...d}:d
      if(expression.widen)for(const side of ['L','R']){
        const key='eyeAperture.'+side
        eyeShape[key]=Math.min(1,(d[key]??0)+.39*expression.widen)
      }
      const [left,right]=sides.map(side=>side.update(eyeShape,sx,sy,sz))
      reshape=shape.length||bendL||bendR||expression.Smile||motion.some(Boolean)?(a,i,x,y,z,dental=false)=>{
        const side=x>=0?left:right,{sign,center}=side,u=Math.abs(x)
        const front=ramp(.08,.26,z), neck=ramp(.08,.25,y)
        let X=x,Y=y,Z=z
        // Lift the cheek pad below the orbit without dragging the white,
        // jaw seam or teeth. Smirks raise only the active side.
        if(!dental&&(liftL||liftR)){
          const pad=(x>=0?liftL:liftR)*fall(u-.198,.036,.123)*fall(y-.428,.025,.084)*front
          Y+=.023*pad
          Z+=.013*pad
          X+=sign*.006*pad
        }
        const cheek=fall(u-.228,.036,.158)*fall(y-.439,.035,.14)*front*d.headCheeks
        X+=sign*.031*cheek+x*.135*d.headJaw*fall(y-.27,.04,.21)*neck
        Y-=.036*d.headChin*fall(y-.17,.025,.122)*fall(u,0,.25)*front
        Z+=.041*cheek+.027*d.headForehead*ramp(.68,.84,y)*front+.024*d.headChin*fall(y-.188,.02,.125)*fall(u,0,.23)*front
        const jowl=d.sag*fall(u-.243,.033,.137)*fall(y-.338,.055,.184)*ramp(-.08,.21,z)
        Y-=.041*jowl
        X+=sign*.022*jowl*fall(y-.272,.032,.105)
        Z+=front*(.021*d.ridge*browRidge(u,y)-.028*d.hollow*fall(u-.238,.029,.119)*fall(y-.36,.013,.095))
        const fold=Math.hypot(x-center.x,(y-center.y)*1.08)-.104
        Z+=.01*d.bags*fall(fold,0,.024)*fall(u-.116,.045,.093)*front*(1-ramp(.514,.556,y))
        const ear=ramp(.305,.394,u)*fall(y-.505,.11,.19)*fall(z+.133,.083,.171)
        const ex=u-.375,ey=y-.505
        X+=sign*ear*(side.earX+ex*side.earScale-ey*side.earAngle)
        Y+=ear*(side.earY+ey*side.earScale+ex*side.earAngle)
        Z+=ear*(side.earZ+(z+.133)*side.earScale)
        const ox=x-center.x,oy=y-center.y,oz=z-center.z
        const eye=fall(Math.sqrt(ox*ox+oy*oy),.075,.146)*ramp(0,.036,u)*ramp(.13,.24,z)*fall(z,.34,.39)
        const lidY=oy*side.aperture
        X+=eye*(side.dx+side.size*(side.c*ox-side.s*lidY)-ox)
        Y+=eye*(side.dy+side.size*(side.s*ox+side.c*lidY)-oy)
        Z+=eye*(side.dz+(side.size-1)*oz)
        const nose=ramp(.305,.407,z)*fall(y-.467,.076,.135)*fall(u,.092,.151)
        X+=nose*(.031*d.noseX+x*(.18*d.noseWidth+.14*d.noseSize))
        Y+=nose*(.028*d.noseY+(y-.467)*(.18*d.noseHeight+.14*d.noseSize))
        Z+=nose*(.043*d.noseDepth+.023*d.noseSize)
        const lip=y-.302,mouth=fall(lip,.033,.109)*fall(u,.144,.255)*ramp(.17,.287,z)*(1-nose)
        X+=mouth*(.029*d.mouthX+x*.225*d.mouthWidth)
        Y+=mouth*(.027*d.mouthY+lip*.31*d.mouthHeight+(.023*d.mouthCurve+.043*(x>=0?bendL:bendR))*ramp(.018,.166,u))
        Z+=mouth*.022*d.mouthDepth
        if(!dental){
          // The baked jaw delta separates coincident upper and lower seam
          // vertices more reliably than a height threshold on the closed face.
          const seam=lip-.42*x*x,lower=jawDelta?ramp(.008,.048,-jawDelta[i+1]):1-ramp(-.009,.009,seam)
          const rim=mouth*fall(seam,.022,.061),centerLip=fall(u,.055,.158)
          const fullness=d.mouthUpper+(d.mouthLower-d.mouthUpper)*lower
          Z+=mouth*.018*fullness*fall(lip,.027,.063)
          const round=Math.min(1,purse+.75*funnel)
          X+=mouth*x*(.17*stretch-.32*round)
          Z+=rim*centerLip*ramp(.328,.363,z+2.36*x*x)*(.023*round+.008*funnel-.005*stretch)
          Y+=rim*centerLip*(.013*upperLip-.003*lower*lowerLip+.004*funnel)
          const seal=ramp(.01,.119,u)
          const drop=Math.max(0,-(jawDelta?.[i+1]??0))
          // Meet partway down the opened jaw. A funnel also lifts the centre
          // of the upper lip, leaving an oval rather than a triangular gap.
          Y+=mouth*fall(seam,.028,.084)*contact*seal*(drop-.039)
          Y+=rim*(.009-.026*lower)*funnel*fall(u,.012,.103)
          Z+=rim*contact*seal*drop*.14
          const mandible=lower*fall(u,.071,.145)*front*ramp(.09,.21,y)*fall(lip,.14,.2)
          X+=mandible*.022*jawShift
          Z+=mandible*.017*jawFwd+.035*puff*fall(u-.212,.035,.121)*fall(y-.36,.032,.126)*front
        }
        const smile=expression.Smile,corner=smile*mouth*ramp(.018,.166,u)
        X+=mouth*smile*x*.18*(style.width??0)
        Y+=corner*(.026*(style.curve??0)+.024*sign*(style.asymmetry??0))-mouth*smile*lip*.22*(style.thinning??0)
        Y+=.024*smile*(style.cheeks??0)*fall(u-.19,.045,.15)*fall(y-.416,.03,.116)*front
        a[i]=X*(1+(sx-1)*neck);a[i+1]=Y+(Y-.2)*(sy-1)*neck;a[i+2]=Z*(1+(sz-1)*neck)
      }:null
      skull.reshape(reshape)
      lastShape=shapeKey
    }
    for(const part of parts)part.update(d,expression,reshape,groom)
    teeth.update(d,expression,reshape,native)
    previous=key
  }
  return {update,dispose(){teeth.dispose();parts.forEach(p=>p.dispose());skull.dispose();sides.forEach(s=>s.dispose());paint.dispose()}}
}

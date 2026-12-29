import * as T from 'three'
import {toothGroups,toothRows} from '../app/clay-tooth-fields.js'
import {dentalStyle} from '../head/dentition.js'
import {dentalColors} from '../head/dental-color.js'
import {dentalDefaults} from './head-properties.js'

const geometryKeys=toothGroups.flatMap(g=>g.controls.filter(c=>!c.color).map(c=>c.id))

// Native vertex tints use the crown's height, flank and distance to gum.
// The Clay cuff is one flat color, so one extra sample covers its whole ribbon.
function enamel(geo,pieces,n){
  const samples=new T.BufferAttribute(new Float32Array((n+1)*3),3)
  const color=new T.BufferAttribute(samples.array.subarray(0,n*3),3)
  geo.setAttribute('color',color)
  const colors=new Float32Array((n+1)*3),tissue=new Float32Array((n+1)*4)
  let i=0
  for(const {points} of pieces)for(const {tip,flank} of points){
    tissue.set([0,1-tip,flank,tip*4],4*i++)
  }
  const shape={arches:[{start:0,gums:n,end:n+1}],colors,tissue}
  const neutral=rgba=>rgba.slice(0,3).every(v=>v===1)
  let last
  return (mesh,gums,material)=>{
    const s={...dentalDefaults,...material},key=JSON.stringify(s)
    if(last===key)return
    last=key
    // Native white means no tint; retain the original ivory and rose clay.
    const tooth=new T.Color(neutral(s.TeethColor)?0xfff2d9:0xffffff).multiplyScalar(1/.863)
    for(let i=0;i<n;i++)tooth.toArray(colors,3*i)
    new T.Color(neutral(s.GumColor)?0xbf6461:0xffffff).toArray(colors,3*n)
    dentalColors(shape,samples,s)
    color.needsUpdate=true
    mesh.material.emissive.fromArray(color.array)
    gums.material.color.fromArray(samples.array,n*3)
  }
}

// Rounded clay crowns on two shallow arches in the v1.5 lip frame.
const soft=x=>Math.sign(x)*Math.abs(x)**.48
function crowns(style){
  const rows=toothRows(style),pieces=[],indices=[]
  let n=0
  for(const lower of [false,true]){
    const band=style==='smooth',pair=style==='buck'
    const count=rows[Number(lower)]
    if(!count)continue
    const pitch=pair?.048:(lower?.186:.204)/count
    for(let i=0;i<count;i++){
      const side=i-(count-1)/2,fang=style==='fangs'&&Math.abs(side)===1.5
      const shift=style==='gap'?.009*Math.sign(side):0
      const cx=side*pitch+shift
      const tilt=style==='crooked'?[.24,-.16,.19,-.32,.2,-.12][i]:0
      const length=lower?0:pair?.021:fang?.024:style==='crooked'?.009+.008*Math.sin(4*i):
        style==='chunky'||band?.009:style==='gap'?.007:0
      const segments=band?96:20,points=[]
      const canine=count>=4&&Math.abs(side)===1.5
      pieces.push({points,lower,canine,cx,front:!lower&&Math.abs(side)<=.5,slot:`tooth${lower?'L':'U'}${i+1}`})
      for(let j=0;j<=10;j++)for(let k=0;k<segments;k++){
        const a=k*2*Math.PI/segments,b=(j-5)*Math.PI/10
        const h=soft(Math.sin(b)),taper=fang?.08+.92*(h+1)/2:1
        const dx=pitch*(style==='chunky'?.47:.493)*soft(Math.cos(b)*Math.cos(a))*taper
        const x=cx+dx+tilt*.012*h
        const y=.311+.019*h+.42*x*x-length*(1-h)/2-tilt*dx
        const z=(lower?.332:.339)-2.36*x*x+.009*soft(Math.cos(b)*Math.sin(a))
        const adj=k===segments-1?n-segments+1:n+1
        const tip=lower?(1+h)/2:(1-h)/2
        points.push({x,y,z,flank:dx/(pitch*.5),extra:length*(1-h)/2,tip,wear:.008*tip**1.4})
        if(j)indices.push(n-segments,n,adj,n-segments,adj,adj-segments)
        n++
      }
    }
  }
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(n*3),3)
  geo.setAttribute('position',pos);geo.setIndex(indices)
  return {pieces,geo,pos,paint:enamel(geo,pieces,n)}
}
// Both ribbons face forward; the inner one hides the baked cavity while the
// outer one adds a scalloped margin over the upper crowns when requested.
function ribbon(skull,name,color,steps){
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array((steps+1)*6),3),faces=[]
  for(let i=0;i<2*steps;i+=2)faces.push(i,i+2,i+1,i+1,i+2,i+3)
  geo.setAttribute('position',pos);geo.setIndex(faces)
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:1}))
  mesh.name=name;skull.parent.add(mesh)
  return mesh
}
function refresh(geo){
  geo.attributes.position.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
}
export function bindTeeth(skull){
  let style='rounded',{pieces,geo,pos,paint}=crowns(style)
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.83,emissiveIntensity:.065}))
  // Attenuate studio lighting inside the cavity without changing the native tint.
  mesh.material.color.setScalar(.68)
  mesh.name='Clay teeth';skull.parent.add(mesh)
  const shadow=ribbon(skull,'Clay mouth lining',0x48151c,32),back=shadow.geometry.attributes.position
  const gums=ribbon(skull,'Clay gums',0xbf6461,72),margin=gums.geometry.attributes.position
  let last
  return {update(d,pose,reshape,{teeth={},material,smileStyle={}}={}){
    const {gumExposure=0,balance=0}=smileStyle
    const jaw=pose.JawOpen,round=Math.min(1,(pose.purse??0)+.75*(pose.funnel??0))
    shadow.visible=jaw>0
    mesh.visible=jaw>0&&d.teeth>0&&d.toothStyle!=='none'
    gums.visible=mesh.visible&&gumExposure>0
    if(!shadow.visible)return
    if(mesh.visible&&style!==d.toothStyle){
      style=d.toothStyle
      geo.dispose()
      ;({pieces,geo,pos,paint}=crowns(style))
      mesh.geometry=geo
    }
    if(mesh.visible)paint(mesh,gums,material)
    const dx=.022*(pose.jawShift??0),dz=.017*(pose.jawFwd??0)
    const seal=Math.max(round,pose.lipContact??0)
    const key=[jaw,dx,dz,round,seal,skull.geometry.attributes.position.version,...geometryKeys.map(k=>d[k]),
      gumExposure,balance,JSON.stringify(teeth)].join(':')
    if(key===last)return
    last=key
    for(let i=0;i<back.count;i++){
      // Carry the lining behind both commissures, beyond the last crown.
      const x=(Math.floor(i/2)-16)*.0105*(1-.33*seal),y=i%2?.323+.018*round:.29
      // Only the middle follows projected lips; the ends stay behind the cheeks.
      const z=.319-2.4*x*x-.012*seal+.046*round*Math.max(0,1-(x/.098)**4)
      if(reshape)reshape(back.array,3*i,x,y,z,true)
      else back.setXYZ(i,x,y,z)
      if(!(i%2)){
        const follow=Math.max(0,Math.min(1,(.145-Math.abs(x))/.074))
        back.setXYZ(i,back.getX(i)+dx*follow,back.getY(i)-.065*jaw,back.getZ(i)+dz*follow)
      }
    }
    refresh(shadow.geometry)
    if(!mesh.visible)return
    const opt=dentalStyle(teeth)
    const {upperShift=0,lowerShift=0,overbite=0,overjet=0,narrow=0}=teeth
    const width=1-.09*narrow,open=jaw*d.teeth,expose=.009*open*gumExposure
    if(gums.visible){
      const count=toothRows(style)[0],pitch=style==='buck'?.048:.204/count
      for(let i=0;i<margin.count;i++){
        const u=(Math.floor(i/2)/72-.5)*count
        const x=u*pitch*width+.014*upperShift
        const scallop=.002*Math.cos(2*Math.PI*(u+count/2))
        const y=.42*x*x+.024*round+.009*seal+(i%2?.33:.307+scallop-expose+.007*opt.recession+.017*(1-open))
        const z=.35+.004*overjet-2.36*x*x-(i%2?.003:0)-seal*(.01+2.2*x*x)
        if(reshape)reshape(margin.array,3*i,x,y,z,true)
        else margin.setXYZ(i,x,y,z)
      }
      refresh(gums.geometry)
    }
    let i=0
    for(const {points,slot,cx,canine,lower,front} of pieces){
      const direction=lower?1:-1
      const phase=opt.seed*2.39996+(lower?1.71:0)+cx*112
      const uneven=.004*opt.irregularity,pair=front?opt.front:0
      const shift=.014*(lower?lowerShift:upperShift)+.011*d[slot+'X']
      const lift=.011*open*d[slot+'Y']+(lower?.014*open*balance:-expose)+direction*.006*open*overbite
      const depth=.006*d[slot+'Z']-direction*.004*overjet+.004*pair+uneven*Math.cos(phase)
      // Leave a short crown even under compounded shortening and wear.
      const length=Math.max(-.025+.008*opt.wear,
        .012*opt.size/1.14+(canine?.014*opt.canine:0)+.011*pair+uneven*Math.sin(phase))
      // Limit combined edits, not the preset silhouette. Upper-only styles
      // leave more room for long incisors and fangs.
      const limit=lower?.014:toothRows(style)[1]?Math.max(.004,.019-points[0].extra):.026
      const travel=direction*lift+open*(length-.008*opt.wear)
      const scale=travel>limit*open?limit*open/travel:1
      // Keep the root fixed; wear flattens the cutting edge rather than
      // translating the entire tooth. Work from rest points on every edit.
      for(const p of points){
        const shrink=.19*opt.recession*(1-p.tip)**2
        const x=width*(p.x+.08*cx*opt.spacing-(p.x-cx)*(.18*opt.spacing+shrink))+shift
        const arc=x*x-p.x*p.x
        const z=p.z+depth-2.36*arc-(lower?.009*jaw:0)-seal*(.01+2.2*x*x)
        const rounded=.008*(opt.round-.32)/.23*p.flank**2*p.tip**2
        const delta=length*p.tip-p.wear*opt.wear-rounded
        let y=p.y+p.extra*(1-open)+.42*arc+scale*(lift+direction*open*delta)
        y-=direction*(.024*round+.009*seal)
        y+=lower?-.026*(1-jaw)-.021*(1-d.teeth):.017*(1-jaw)+.021*(1-d.teeth)
        if(reshape)reshape(pos.array,i*3,x,y,z,true)
        else pos.setXYZ(i,x,y,z)
        if(lower)pos.setXYZ(i,pos.getX(i)+dx,pos.getY(i)-.065*jaw,pos.getZ(i)+dz)
        i++
      }
    }
    refresh(geo)
  },dispose(){
    for(const part of [mesh,shadow,gums]){
      part.removeFromParent();part.geometry.dispose();part.material.dispose()
    }
  }}
}

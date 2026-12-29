import * as T from 'three'
import {lashProfile} from './lash-coverage.js'
import {lashColor} from './lash-color.js'
import {lashSettings} from './head-properties.js'

const V=(x,y,z)=>new T.Vector3(x,y,z)
const circle=fn=>Array.from({length:32},(_,i)=>fn(Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)))
const side=value=>value==='left'?1:value==='right'?-1:0

// Landmarks are on the unscaled ClayHead, not in body space. Retain their vertex
// indices across design changes so each piece follows the same patch of clay.
export function bindDetails(skull){
  const geo=skull.geometry,{position:p,clayRest}=geo.attributes,rest=clayRest||p.clone()
  const jaw=geo.morphAttributes.position?.[skull.morphTargetDictionary?.JawOpen]
  const group=new T.Group(),lids=[],fans=[],anchors=new Map(),creases=[]
  group.name='Clay details';skull.parent.add(group)
  skull.parent.traverse(node=>{
    const name=node.userData.name||node.name
    if(/^(Eyelid|LowerLid)\.[LR]$/.test(name))lids.push({node,sign:name.endsWith('L')?1:-1,lower:name.startsWith('Lower')})
  })
  function anchor(x,y,z){
    const key=[x,y,z].join(':')
    if(!anchors.has(key)){
      let index=0,best=Infinity
      for(let i=0;i<rest.count;i++){
        const dist=(rest.getX(i)-x)**2+(rest.getY(i)-y)**2+.08*(rest.getZ(i)-z)**2
        if(dist<best){best=dist;index=i}
      }
      anchors.set(key,index)
    }
    const i=anchors.get(key),point=new T.Vector3().fromBufferAttribute(p,i)
    if(jaw&&opening)point.addScaledVector(new T.Vector3().fromBufferAttribute(jaw,i),opening)
    return point
  }
  function part(name,geometry,material,parent=group){
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh)
    return mesh
  }
  function tube(name,path,r,mat,closed=false,parent){
    return part(name,new T.TubeGeometry(new T.CatmullRomCurve3(path,closed),closed?64:16,r,8,closed),mat,parent)
  }
  function bead(name,point,r,mat){
    const mesh=part(name,new T.SphereGeometry(r,20,14),mat)
    mesh.position.copy(point)
  }
  function glasses(d){
    if(eyes.length!==2)return
    const mat=new T.MeshStandardMaterial({color:d.detailFrameColor,roughness:.35})
    const square=d.detailGlasses==='square',curve=x=>Math.sign(x)*Math.abs(x)**(square?.54:1)
    const y=(eyes[0].pivot.position.y+eyes[1].pivot.position.y)/2+.008
    const rx=.089*(eyes[0].pivot.scale.x+eyes[1].pivot.scale.x)/2
    const ry=(square?.077:.091)*(eyes[0].pivot.scale.y+eyes[1].pivot.scale.y)/2
    const cx=Math.max(rx+.018,...eyes.map(e=>Math.abs(e.pivot.position.x)))
    const z=Math.max(...eyes.map(e=>e.pivot.position.z+.106*e.pivot.scale.z))
    // The bulbous nose can project past both eyes. Bend the inner rims over
    // its upper slope, sampling the current sculpt rather than the default nose.
    const front=[]
    for(let i=0;i<p.count;i++)if(p.getZ(i)>z-.024&&p.getY(i)>y-ry-.02)front.push(i)
    function fit(x,h){
      let depth=z
      for(const i of front)if(Math.abs(p.getX(i)-x)<.017&&Math.abs(p.getY(i)-h)<.017)depth=Math.max(depth,p.getZ(i)+.017)
      return V(x,h,depth)
    }
    for(const s of [-1,1]){
      tube('Glasses rim',circle((u,v)=>fit(s*(cx+rx*curve(u)),y+ry*curve(v))),.008,mat,true)
      const ear=anchor(s*.383,.618,-.085),temple=anchor(s*.328,.607,.04)
      const width=Math.max(Math.abs(temple.x)+.033,Math.abs(ear.x)-.01)
      tube('Glasses arm',[V(s*(cx+rx),y,z),V(s*(cx+rx+.032),y,z-.005),V(s*width,y,.15),V(s*width,ear.y+.015,ear.z+.046),ear],.0065,mat)
    }
    tube('Glasses bridge',[fit(rx-cx,y),fit(0,y+.012),fit(cx-rx,y)],.007,mat)
  }
  function earrings(d){
    const mat=new T.MeshStandardMaterial({color:d.detailMetalColor,metalness:.55,roughness:.29})
    for(const s of [-1,1]){
      const lobe=anchor(s*.398,.397,-.082)
      lobe.z+=.006
      const hoop=d.detailEarrings==='hoops'
      bead('Earring stud',lobe,hoop?.011:.019,mat)
      if(hoop)tube('Earring hoop',circle((u,v)=>V(lobe.x+.029*u,lobe.y+.038*(v-1),lobe.z-.016*s*u)),.006,mat,true)
    }
  }
  // One tapered fan per lid in the local frame of the eye's design pivot.
  // The two lids rotate independently; no shape or pose changes touch the source.
  function lashes(d,{style='default',settings}={}){
    const g=lashSettings(settings)
    if(style==='none'||style!=='default'&&!g.bEnableGrooms||!(g.UpperLength||g.LowerLength))return
    const color=new T.Color(...lashColor(g))
    const mat=new T.MeshStandardMaterial({color,roughness:g.Roughness})
    for(const {node,sign:s,lower} of lids){
      const length=lower?g.LowerLength:g.UpperLength
      if(!length)continue
      const {density,diameter,length:reach}=lashProfile(style,lower)
      const h=lower?-1:1,count=Math.max(2,Math.round((lower?2.4:4.5)*density*(1+.6*d.lashDensity)))
      const lash=new T.Group();lash.name=lower?'Lower lashes':'Upper lashes';node.add(lash)
      fans.push(lash)
      // The sculpt's cut edge is a semicircle at z=0, outer radius .0865.
      // Keep roots inside the lip, not on a second animated sphere.
      const radius=.0864
      const start=(lower?-.32:-.39)-.28*d.lashCoverage,end=1.16+.18*d.lashCoverage
      const width=(.0009+.0027*g.FibreWidth)*diameter/2.8*d.detailLashes*(lower?.65:1)
      const arc=t=>V(s*radius*Math.sin(t),h*radius*Math.cos(t),0)
      // The upper lid already carries the sculpted Lid crease.
      if(lower)tube('Lash line',Array.from({length:33},(_,i)=>arc(start+(end-start)*i/32)),width*.65,mat,false,lash)
      const vertices=[],indices=[]
      for(let i=0;i<count;i++){
        const u=i/(count-1),t=start+u*(end-start),root=arc(t)
        const profile=.55+.52*u
        const size=(lower?.024:.059)*length*reach/.85*d.detailLashes*profile
        const sweep=(g.Fan*.7)*u*u
        // Neighbouring tips converge in threes without moving the roots.
        const target=Math.min(count-1,3*Math.floor(i/3)+1)
        const gather=(target-i)*(end-start)/(count-1)*radius*g.Clumping*Math.min(1,size/.019)
        const sin=Math.sin(t),cos=Math.cos(t)
        for(let j=0;j<=6;j++){
          const f=j/6,r=width*(1-f**1.5),out=size*f,along=gather*f*f
          const x=root.x+s*(out*(sin+sweep)+along*cos),y=root.y+h*(out*cos-along*sin)
          const z=out*(.36-1.35*g.Curl*f)
          const ring=vertices.length/3
          if(j===6){
            vertices.push(x,y,z)
            for(let k=0;k<8;k++)indices.push(ring-8+k,ring-8+(k+1)%8,ring)
            continue
          }
          for(let k=0;k<8;k++){
            const a=k*Math.PI/4,b=r*Math.cos(a),n=ring+k,next=ring+(k+1)%8
            vertices.push(x-h*cos*b,y+s*sin*b,z+r*Math.sin(a))
            if(j)indices.push(n-8,next-8,n,n,next-8,next)
          }
        }
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.BufferAttribute(new Float32Array(vertices),3))
      geo.setIndex(indices);geo.computeVertexNormals()
      part('Lash',geo,mat,lash)
    }
  }
  function marks(d){
    const mole=side(d.detailMole),scar=side(d.detailScar)
    if(mole)bead('Beauty mark',anchor(mole*.221,.409,.305),.009,new T.MeshStandardMaterial({color:'#482419'}))
    if(scar){
      const path=[0,1,2,3,4].map(i=>anchor(scar*(.256-.011*i),.493-.019*i,.29))
      const tint=new T.Color(d.skin).lerp(new T.Color('#ffb49c'),.37)
      tube('Cheek scar',path,.0045,new T.MeshStandardMaterial({color:tint}))
    }
  }
  // Only edit the private working copy. A fresh external reshape supersedes
  // these saved depths; a pose-only update must never accumulate indentation.
  let version=-1,opening=0,previous='',savedNormals=null
  function dimples(amount){
    const restore=version===p.version&&creases.length>0
    if(restore)for(const [i,z] of creases)p.setZ(i,z)
    creases.length=0
    if(amount)for(let i=0;i<rest.count;i++){
      if(rest.getZ(i)<.21)continue
      const r=((Math.abs(rest.getX(i))-.19)/.028)**2+((rest.getY(i)-.328)/.041)**2
      if(r>=1)continue
      creases.push([i,p.getZ(i)])
      p.setZ(i,p.getZ(i)-.016*amount*(1-r)**2)
    }
    if(restore||creases.length){
      p.needsUpdate=true
      const normals=geo.attributes.normal
      if(creases.length){
        if(!restore)savedNormals=normals?.array.slice()
        geo.computeVertexNormals()
      }else if(savedNormals){normals.array.set(savedNormals);normals.needsUpdate=true}
    }
    version=p.version
  }
  function clear(){
    const materials=new Set()
    for(const obj of [group,...fans]){
      for(const child of obj.children){child.geometry.dispose();materials.add(child.material)}
      obj.clear()
      if(obj!==group)obj.removeFromParent()
    }
    fans.length=0
    materials.forEach(m=>m.dispose())
  }
  function update(d,expression={},reshape,groom){
    opening=expression.JawOpen||0
    const key=JSON.stringify([d,groom,expression.Smile,expression.Frown,expression['Corner.L'],expression['Corner.R'],opening])
    if(previous!==key||version!==p.version){
      clear();dimples(d.detailDimples)
      if(d.detailGlasses&&d.detailGlasses!=='none')glasses(d)
      if(d.detailEarrings&&d.detailEarrings!=='none')earrings(d)
      if(d.detailLashes)lashes(d,groom)
      marks(d);previous=key
    }
  }
  return {update,dispose(){clear();dimples(0);group.removeFromParent()}}
}

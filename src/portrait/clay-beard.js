import * as T from 'three'
import {beardGroups} from '../app/clay-beard-fields.js'

const {sin,cos,abs,sqrt,PI}=Math
function ease(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Cylindrical chart around the jaw, in the unit-height v1.5 rest frame.
// Cache the frontmost triangle and barycentric weights at each root. Sampling
// the same triangle after sculpting also carries the lip corners with a smile.
function jawChart(rest,index){
  const bins=new Map(),angle=[],height=[],radius=[]
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],z=rest[i+2]+.053
    angle.push(Math.atan2(x,z));height.push(rest[i+1]);radius.push(Math.hypot(x,z))
  }
  for(let i=0;i<(index?.length??angle.length);i+=3){
    const a=index?.[i]??i,b=index?.[i+1]??i+1,c=index?.[i+2]??i+2
    const x=angle[a],y=height[a],u=angle[b]-x,v=height[b]-y,s=angle[c]-x,t=height[c]-y
    const det=u*t-s*v
    if(Math.abs(det)<1e-10||abs(u)>PI||abs(s)>PI||y>.72||Math.abs(x)>1.9)continue
    const tri={a,b,c,x,y,u,v,s,t,det}
    for(let j=Math.floor(Math.min(x,x+u,x+s)*16);j<=Math.floor(Math.max(x,x+u,x+s)*16);j++){
      for(let k=Math.floor(Math.min(y,y+v,y+t)*50);k<=Math.floor(Math.max(y,y+v,y+t)*50);k++){
        const key=j*100+k
        if(!bins.has(key))bins.set(key,[])
        bins.get(key).push(tri)
      }
    }
  }
  return (theta,h)=>{
    let best=0,anchor
    for(const {a,b,c,x,y,u,v,s,t,det} of bins.get(Math.floor(theta*16)*100+Math.floor(h*50))??[]){
      const B=((theta-x)*t-(h-y)*s)/det,C=((h-y)*u-(theta-x)*v)/det,A=1-B-C
      if(Math.min(A,B,C)<-1e-6)continue
      const r=A*radius[a]+B*radius[b]+C*radius[c]
      if(r>best){best=r;anchor={a:a*3,b:b*3,c:c*3,A,B,C}}
    }
    return anchor
  }
}

function build(chart,part,d){
  const style=d[part+'Style'],width=d[part+'Width'],length=d[part+'Length'],thick=d[part+'Thickness'],height=d[part+'Height'],curve=d[part+'Curve']
  const roots=[],offsets=[],indices=[]
  // Each surface has its own grid; skip uncovered cells on partial test meshes.
  function grid(cols,rows,point){
    const stride=cols+1
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const [root,x,y,z]=point(i/cols,j/rows)
      const n=roots.length
      roots.push(root);offsets.push(x,y,z)
      if(i&&j&&root&&roots[n-1]&&roots[n-stride]&&roots[n-stride-1])
        indices.push(n-stride-1,n-1,n,n-stride-1,n,n-stride)
    }
  }
  if(part==='moustache'){
    const pencil=style==='pencil',curl=style==='handlebar'
    const span=(curl?.52:pencil?.345:.404)*(1+.23*width),size=(pencil?.009:curl?.025:.032)*(1+.43*thick)
    for(const side of [-1,1]){
      const anchors=[]
      grid(48,18,(u,v)=>{
        const end=ease(.55,1,u),turn=curl?ease(.66,1,u):0
        const theta=side*span*(u-.09*turn)+side*.027*length*u*u
        const h=.348+.008*height-.009*u+.004*sin(PI*u)
        const root=anchors[u]??=chart(theta,h)
        const phi=v*2*PI,r=size*Math.pow(Math.max(0,sin(PI*u)),.46)*(1.15-.4*u)
        const lift=(curl?.072*turn:.0)+end*.034*curve+length*.01*u
        const reach=curl?.032*end:0
        const depth=.004+.93*r*cos(phi)+(curl?.027:.004)*end
        return [root,side*reach+depth*sin(theta),lift+r*sin(phi)*(1+.26*length),depth*cos(theta)]
      })
    }
  }else{
    const burns=style==='sideburns',goatee=style==='goatee',stubble=style==='stubble'
    const spread=goatee?.335+.11*width:1.46+.085*width
    for(const side of burns?[-1,1]:[1]){
      function band(u){
        const theta=burns?side*(1.32+(u-.5)*(.31+.14*width)):(2*u-1)*spread
        const t=abs(theta),outer=ease(.28,.62,t),temple=ease(.85,1.41,t)
        const top=(burns?.598-.025*(2*u-1)**2:.242+.092*outer+.225*temple)+.017*height
        const bottom=burns?.353-.062*length+.026*curve*(2*u-1):.134+.117*ease(.18,1.49,t)+.01*height
        return {theta,top,bottom}
      }
      if(stubble){
        // Deterministic short clay flecks rather than a transparent overlay.
        const jitter=n=>sin(278*n+18)*.5
        for(let i=0;i<82;i++)for(let j=0;j<10;j++){
          const seed=i*10+j,{theta,top,bottom}=band((i+.5+.68*jitter(seed))/82)
          const h=bottom+(top-bottom)*((j+.5+.66*jitter(seed*3))/10)+.014*curve*cos(theta*3)
          const root=chart(theta,h),r=.0028*(1+.44*thick),l=.005*(1+.65*length)
          grid(5,3,(u,v)=>{
            const w=PI*(v-.5),x=r*cos(w)*sin(u*2*PI),z=r*cos(w)*cos(u*2*PI)+.001+l*v*.36
            return [root,x*cos(theta)+z*sin(theta),-l*sin(w),z*cos(theta)-x*sin(theta)]
          })
        }
      }else{
        grid(burns?20:goatee?42:112,32,(u,v)=>{
          const {theta,top,bottom}=band(u),t=abs(theta)
          const edge=sqrt(Math.max(0,1-(2*u-1)**(goatee||burns?4:16)))
          const h=(top+bottom)/2+(top-bottom)*(.5-v)*edge
          const roll=sqrt(Math.max(0,4*v*(1-v)))*edge
          const flute=cos((goatee?26:34)*theta+curve*2*v+.36*sin(theta*12))
          const depth=(burns?.031:.062)*(1+.45*thick)*roll*(1+.067*flute)-.006
          const drop=burns?0:(.073+.064*length)*(.8+.2*cos(t*2))*(1+.35*curve*cos(t*3))
          return [chart(theta,h),depth*sin(theta),-drop*roll*v,depth*cos(theta)]
        })
      }
    }
  }
  const geometry=new T.BufferGeometry(),position=new T.BufferAttribute(new Float32Array(offsets.length),3)
  geometry.setAttribute('position',position);geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({roughness:.78,side:T.DoubleSide}))
  mesh.name='Clay '+part;mesh.castShadow=mesh.receiveShadow=true
  return {mesh,fit(p,morph,jaw){
    for(let i=0;i<roots.length;i++){
      if(!roots[i])continue
      const {a,b,c,A,B,C}=roots[i]
      for(let k=0;k<3;k++){
        const delta=morph?jaw*(A*morph[a+k]+B*morph[b+k]+C*morph[c+k]):0
        position.array[i*3+k]=offsets[i*3+k]+A*p[a+k]+B*p[b+k]+C*p[c+k]+delta
      }
    }
    position.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere()
  },dispose(){mesh.removeFromParent();geometry.dispose();mesh.material.dispose()}}
}

export function bindBeard(skull){
  const geo=skull.geometry,p=geo.attributes.position,rest=geo.attributes.clayRest?.array??p.array.slice()
  const morph=geo.morphAttributes.position?.[skull.morphTargetDictionary?.JawOpen]?.array
  let chart
  const parts=beardGroups.map(({controls})=>{
    const prefix=controls[0].id.replace(/Style$/,'')
    let shape,lastKey,lastVersion,lastJaw
    return {update(d,jaw){
      const style=d[prefix+'Style']
      if(!style||style==='none'){
        shape?.dispose();shape=null;return
      }
      const fields=Object.fromEntries(controls.map(f=>[f.id,d[f.id]??f.default]))
      const key=JSON.stringify(controls.filter(f=>!f.color).map(f=>fields[f.id]))
      if(!shape||key!==lastKey){
        shape?.dispose();chart??=jawChart(rest,geo.index?.array)
        shape=build(chart,prefix,fields);lastKey=key;lastVersion=-1
        skull.parent.add(shape.mesh)
        shape.mesh.position.copy(skull.position);shape.mesh.quaternion.copy(skull.quaternion);shape.mesh.scale.copy(skull.scale)
      }
      shape.mesh.material.color.set(fields[prefix+'Color'])
      if(lastVersion!==p.version||lastJaw!==jaw){
        shape.fit(p.array,morph,jaw);lastVersion=p.version;lastJaw=jaw
      }
    },dispose(){shape?.dispose();shape=null}}
  })
  return {update(d,expression){for(const part of parts)part.update(d,expression?.JawOpen??0)},
    dispose(){for(const part of parts)part.dispose();chart=null}}
}

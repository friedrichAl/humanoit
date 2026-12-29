import * as T from 'three'
import {hairGroups} from '../app/clay-hair-fields.js'

const {sin,cos,PI,pow,abs,max,min}=Math, tau=2*PI
const clamp=x=>max(0,min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const fields=hairGroups[0].controls
const defaults=Object.fromEntries(fields.map(f=>[f.id,f.default]))
const V=(x,y,z)=>new T.Vector3(x,y,z)

// Sample a polar height field on the reshaped head. Normalize the three axes
// independently; exclude protrusions (ears, eyes, nose) from the scalp fit.
function scalp(skull,d){
  const sx=1+.13*(d.headWidth||0),sy=1+.115*(d.headHeight||0),sz=1+.12*(d.headDepth||0)
  const cols=48,rows=22,stride=cols+1,sum=new Float32Array(stride*(rows+1)),weight=sum.slice()
  const p=skull.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)/sx/.347,y=((p.getY(i)-.2)/sy-.4)/.4,z=(p.getZ(i)/sz+.08)/.397
    const r=Math.hypot(x,y,z)
    if(r<.88||r>1.10||y<-.74||(y<.1&&z>-.45))continue
    const a=(Math.atan2(x,z)/tau+1)%1*cols,b=Math.acos(y/r)*rows/2.5
    const u=Math.floor(a),v=Math.floor(b)
    for(let j=v;j<=v+1;j++)for(let k=u;k<=u+1;k++){
      const w=(1-abs(k-a))*(1-abs(j-b)),index=j*stride+k%cols
      sum[index]+=w*r;weight[index]+=w
    }
  }
  for(let i=0;i<sum.length;i++)sum[i]=weight[i]?sum[i]/weight[i]:1
  for(let i=0;i<sum.length;i+=stride)sum[i+cols]=sum[i]
  function at(a,b,lift=0){
    const u=((a/tau%1+1)%1)*cols,v=min(rows-.001,max(0,b*rows/2.5)),i=Math.floor(v)*stride+Math.floor(u)
    const f=u%1,g=v%1
    const r=(sum[i]*(1-f)+sum[i+1]*f)*(1-g)+(sum[i+stride]*(1-f)+sum[i+stride+1]*f)*g
    // Lift the cap and its locks together, fading to zero at the scalp seam.
    const crown=max(0,lift)*d.hairCrown*smooth((cos(b)-.35)/.65)*(d.hairCrown>0?1.1:.48)
    return V((.347*r+lift)*sin(a)*sin(b),.6+(.4*r+lift)*cos(b)+crown,-.08+(.397*r+lift)*cos(a)*sin(b))
  }
  return {at,sx,sy,sz}
}

function sculpt(skull,d){
  const {at,sx,sy,sz}=scalp(skull,d)
  const {hairStyle:style,hairLength:length,hairVolume:volume,hairCurl:curl,hairTexture:texture}=d
  const color=new T.Color(d.hairColor),silver=new T.Color('#e3ded6')
  const gray=1-(1-d.hairGray)*(1-.94*smooth(((d.age??30)-34)/51))
  const positions=[],colors=[],indices=[]
  function vertex(p,tone,streak){
    const mix=clamp(gray+gray*(1-gray)*streak)
    positions.push(p.x*sx,.2+(p.y-.2)*sy,p.z*sz)
    for(const c of ['r','g','b'])colors.push(tone*(color[c]*(1-mix)+silver[c]*mix))
  }
  // Each row is a closed ring. The cap and all locks share one draw call.
  function rings(n,rows,emit){
    const start=positions.length/3
    for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
      emit(i*tau/n,j/rows,j)
      if(j){
        const a=start+(j-1)*n+i,b=start+(j-1)*n+(i+1)%n
        indices.push(a,a+n,b,b,a+n,b+n)
      }
    }
  }
  const buzz=style==='buzz',bald=style==='crown',recede=style==='receding'
  const loose=['medium','long','bob'].includes(style)
  const part=.65*d.hairPart+(style==='part'?.4:0)
  const size=1+.35*volume+.12*length
  const lift=(buzz?.016:loose?.069:style==='curly'?.082:style==='slick'?.043:.052)*size
  function edge(a){
    const front=smooth((cos(a)-.14)/.72),back=smooth((-cos(a)-.12)/.63)
    const temples=smooth((abs(sin(a))-.66)/.34)
    const edgeAngle=1.43-.55*front+.72*back-.16*d.hairLine*front+.035*cos(5*a+part)+
      .10*length*(.35+.65*back)-(recede?.35*front*(1-.34*cos(6*a)):0)
    const offset=.19*d.hairTemples*temples+.21*d.hairFringe*front**2
    return offset<0?edgeAngle+max(offset,-.65*max(0,edgeAngle-start)):edgeAngle+offset
  }
  const start=bald?.59+.09*d.hairLine:0
  rings(128,40,(a,t,j)=>{
    const v=clamp((j-(bald?2:0))/(bald?36:38)),b=start+(edge(a)-start)*v
    const flow=a-part*(1-.8*v)+.13*sin(4*b)*curl,groove=cos((buzz?36:17)*flow+2*b)
    const wave=sin(9*a+5*b)*sin(7*b+3*a),sculpt=sin(b)*(.12*groove+.23*curl*wave)
    const roll=j===40||bald&&j===0?-.032:j===39||bald&&j===1?.35*lift:lift*(1+sculpt)
    const p=at(b===0?0:a,b,roll+.0017*texture*sin(41*a)*sin(55*b)*sin(b))
    vertex(p,.88+sin(b)*(.08*groove+.045*wave),sin(b)*(.6*sin(7*flow)+.7*groove))
  })
  // Swept rounded clay locks, with a transported section frame so loops,
  // waves and hanging braids do not flip as the tangent turns vertically.
  function lock(path,radius,seed,steps=20,flat=1){
    let center,normal,binormal,r
    rings(12,steps,(a,t,j)=>{
      if(a===0){
        center=path(t)
        const tangent=path(min(1,t+.001)).sub(path(max(0,t-.001))).normalize()
        if(!normal)normal=abs(tangent.z)<.9?V(0,0,1):V(1,0,0)
        binormal=tangent.clone().cross(normal).normalize()
        normal=binormal.clone().cross(tangent)
        r=radius*pow(max(0,sin(PI*t)),.38)*(1.18-.43*t)
      }
      const rib=cos(4*a+t*3+seed),w=r*(1+.052*texture*rib)
      const p=center.clone().addScaledVector(normal,w*cos(a)*flat).addScaledVector(binormal,-w*sin(a))
      vertex(p,1+.085*sin(seed*23)+.055*rib,.95*sin(seed*15)+.55*cos(a))
    })
  }
  if(!buzz&&!bald){
    const tied=['bun','ponytail','braids','slick'].includes(style)
    const messy=style==='messy',curly=style==='curly'
    // Sweep away from the part (or up toward the crown for tied styles).
    for(let i=0;i<16;i++){
      const a=part+tau*(i+.5)/16,sign=i<8?1:-1,front=smooth(cos(a)),k=sin(i*17)
      const sweep=tied?0:sign*(style==='part'?.84:.52)*front
      lock(t=>{
        const q=a+sweep*t+.105*curl*sin(7*t+i)+(messy?.42*k*t:0)
        const b=edge(q)*(.15+.87*t)+(.063+.075*length)*front*t+(messy?.13*k*t:0)
        const h=lift*(.28+(.78+.36*front)*sin(PI*t))+(messy?.115*t*(1+.6*k):0)
        return at(q,b,h)
      },(tied?.044:.065)*size*(1+.12*k),i,22)
    }
    if(curly)for(let i=0;i<54;i++){
      const a=i*2.4,b=edge(a)*Math.sqrt((i+.5)/54)
      lock(t=>at(a+.19*cos(6*t)/max(.38,sin(b)),b+.155*sin(6*t),lift*(.83+.25*sin(PI*t))),.059*size,i,18)
    }
    if(loose)for(let i=0;i<19;i++){
      const side=i<9?-1:1,a=1.04+(tau-2.08)*i/18,fall=style==='long'?.83:style==='bob'?.48:.35
      const root=at(a,1.16,lift*.66),reach=fall*(1+.34*length)+(style==='bob'?0:.043*sin(16*i))
      lock(t=>{
        const p=root.clone(),wave=sin(9*t+i*.56)*curl
        p.x+=side*(.063*sin(PI*t)+.034*t*wave);p.y-=reach*t
        p.z+=-.074*sin(PI*t)+.05*t*wave+(style==='bob'?.085*t*t:0)
        return p
      },.102*(1+.22*volume),i,24)
    }
    if(style==='bun')for(let i=0;i<9;i++){
      const a=tau*i/9
      lock(t=>V(.12*size*cos(a+2*t)*sin(PI*t),.83+.27*size*t,-.326+.12*size*sin(a+2*t)*sin(PI*t)),.076*size,i)
    }
    if(style==='ponytail')for(let i=0;i<8;i++){
      const a=i*tau/8
      lock(t=>V(.078*size*cos(a)*sin(PI*t)+.085*curl*sin(8*t),.875+.105*sin(PI*t)-(.64+.23*length)*t*t,-.32-.32*sin(t*2)+.07*sin(a)*sin(PI*t)),.072*size,i)
    }
    if(style==='braids')for(const sign of [-1,1])for(let i=0;i<3;i++){
      lock(t=>{
        const a=t*(21+curl*12)+i*tau/3
        return V(sign*(.27+.126*sin(2*t)+.042*cos(a)),.745-(.67+.19*length)*t,-.325+.043*sin(2*a)+.105*t*t)
      },.054*size,i,62)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  return geometry
}

export function bindHair(skull){
  let mesh,previous
  function dispose(){
    if(mesh){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();mesh=null}
    previous=null
  }
  function update(source={},expression){
    const d={...defaults,...source}
    if(d.hairStyle==='none'){dispose();return}
    const key=JSON.stringify([d.age,d.headWidth,d.headHeight,d.headDepth,d.headForehead,...fields.map(f=>d[f.id])])
    if(previous===key)return
    const geometry=sculpt(skull,d)
    if(!mesh){
      mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}))
      mesh.name='ClayHair';skull.parent.add(mesh)
    }else{mesh.geometry.dispose();mesh.geometry=geometry}
    mesh.material.roughness=.22+.75*d.hairRoughness
    previous=key
  }
  return {update,dispose}
}

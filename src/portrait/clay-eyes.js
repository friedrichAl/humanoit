import {BufferAttribute,Color,Vector2,Vector3,Vector4} from 'three'

// Both globes are separate islands of Skull, including the raised brown beads.
// Weld UV seams for classification only. Spatial masks alone hit the nose bridge
// and the recessed lids, especially when the character looks to the side.
function globeMask(geo){
  const {position:p}=geo.attributes,parents=new Int32Array(p.count),weld=new Map()
  for(let i=0;i<p.count;i++){
    const key=`${p.getX(i)},${p.getY(i)},${p.getZ(i)}`
    parents[i]=weld.get(key)??i
    weld.set(key,i)
  }
  function root(i){
    while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}
    return i
  }
  const index=i=>geo.index?.getX(i)??i
  for(let i=0;i+2<(geo.index?.count??p.count);i+=3){
    const a=root(index(i))
    parents[root(index(i+1))]=a
    parents[root(index(i+2))]=a
  }
  const globes=new Set()
  for(let i=0;i<p.count;i++){
    if(Math.abs(Math.abs(p.getX(i))-.093)<.009&&Math.abs(p.getY(i)-.596)<.009&&p.getZ(i)>.331)globes.add(root(i))
  }
  geo.setAttribute('clayGlobe',new BufferAttribute(Float32Array.from(parents,i=>Number(globes.has(root(i)))),1))
}

export function bindEyes(skull,uniforms){
  globeMask(skull.geometry)
  const gaze=new Vector2(),point=new Vector3(),surface=new Vector3(),shape=new Vector4()
  const white=new Color(),left=new Color(),right=new Color()
  Object.assign(uniforms,{
    clayGaze:{value:gaze},claySurface:{value:surface},clayEyeShape:{value:shape},
    clayWhite:{value:white},clayLeft:{value:left},clayRight:{value:right},
    clayEdit:{value:new Vector2()},clayDepth:{value:new Vector2()}
  })
  let follow=false,x=0,y=0
  // Keep diagonal targets on the visible cap of the globe. A small idle
  // movement should not instantly replace the sculpted bead with a flat iris.
  function aim(x,y){
    const travel=Math.hypot(x,y),scale=1/Math.max(1,travel)
    gaze.set(x*scale,y*scale)
    const t=Math.min(1,travel/.16)
    uniforms.clayTravel.value=t*t*(3-2*t)
  }
  uniforms.clayTravel={value:0}
  const previous=skull.onBeforeRender
  skull.onBeforeRender=function(renderer,scene,camera,...rest){
    previous.call(this,renderer,scene,camera,...rest)
    if(!follow)return
    skull.worldToLocal(camera.getWorldPosition(point))
    point.sub(origin).normalize()
    aim(Math.max(-1,Math.min(1,point.x*1.9)),Math.max(-1,Math.min(1,point.y*2.3)))
  }
  const origin=new Vector3()
  function update(d,{lookX=0,lookY=0}={}){
    // Native gaze is subject-relative; Clay paint uses screen coordinates.
    follow=!!d.gazeCamera;x=-lookX;y=lookY;aim(x,y)
    origin.set(0,.2+(.396+.0155*(d['eyeHeight.L']+d['eyeHeight.R']))*(1+.115*d.headHeight),.251*(1+.12*d.headDepth))
    surface.set(d.eyeGlint??0,d.eyeGlintSize??0,d.eyeGloss??0)
    white.set(d.sclera??'#fff4de')
    const shared=surface.lengthSq()||(d.sclera??'#fff4de')!=='#fff4de'
    for(const side of ['L','R']){
      const get=id=>d[id+'.'+side]??0, isLeft=side==='L', channel=isLeft?'x':'y'
      const color=(d.irisSplit?d['irisColor.'+side]:d.iris)??'#482414'
      const iris=get('irisSize'),pupil=get('eyePupil')
      ;(isLeft?left:right).set(color)
      shape[channel]=.031*(1+.41*iris)
      shape[isLeft?'z':'w']=.014*(1+.73*pupil)
      uniforms.clayEdit.value[channel]=Number(!!(shared||iris||pupil||color!=='#482414'))
      uniforms.clayDepth.value[channel]=(1+.17*get('eyeSize'))*(1+.12*d.headDepth)
    }
  }
  return {update,dispose(){skull.onBeforeRender=previous}}
}

export const eyeVertex=`
attribute float clayGlobe;
uniform vec2 clayEdit, clayDepth;
uniform float clayTravel;
varying vec3 vGlobeNormal;
varying float vGlobe, vEyeMix;
void claySmoothEye(inout vec3 pos){
  bool left = clayRest.x > 0.0;
  // Negative marks an authored globe: retain its atlas, but skip skin paint.
  vEyeMix = max(clayTravel,left ? clayEdit.x : clayEdit.y);
  vGlobe = clayGlobe * (vEyeMix > 0.0 ? 1.0 : -1.0);
  vGlobeNormal = vec3(0.0);
  if(vGlobe > .5){
    vec3 center = left ? vec3(.1034,.5967,.2514) : vec3(-.0992,.5957,.2516);
    vec3 q = clayRest-center;
    vec2 xy = q.xy/vec2(.073,.079);
    // Project the raised bead onto the original curved white. Keep the
    // silhouette and use the same normal field across all atlas seams.
    float cap = .077*sqrt(max(0.0,1.0-dot(xy,xy)));
    float dz = (cap-q.z)*smoothstep(.031,.051,q.z);
    pos.z += dz*vEyeMix*(left ? clayDepth.x : clayDepth.y);
    vGlobeNormal = normalMatrix*(vec3(q.xy,q.z+dz)/vec3(.073*.073,.079*.079,.077*.077));
  }
}`

export const eyeFragment=`
varying vec3 vGlobeNormal;
varying float vGlobe, vEyeMix;
uniform vec2 clayGaze;
uniform vec3 clayWhite, clayLeft, clayRight, claySurface;
uniform vec4 clayEyeShape;
float clayDisc(float dist,float radius,float aa){
  return 1.0-smoothstep(radius-aa,radius+aa,dist);
}
vec3 clayEye(vec3 p,inout vec3 light){
  bool left = p.x > 0.0;
  vec2 center = left ? vec2(.093,.5967) : vec2(-.0901,.5957);
  vec2 q = p.xy-center-clayGaze*vec2(.034,.030);
  float r = length(q);
  float aa = max(.00055,.55*fwidth(r));
  float iris = left ? clayEyeShape.x : clayEyeShape.y;
  float pupil = min(.88*iris,left ? clayEyeShape.z : clayEyeShape.w);
  float front = smoothstep(.25,.275,p.z);
  vec3 pigment = left ? clayLeft : clayRight;
  float edge = clayDisc(r,.91*iris,aa+.001);
  vec3 ring = pigment*(.32+edge*(.83-.31*q.y/iris));
  ring = mix(ring,vec3(.006,.003,.002),clayDisc(r,pupil,aa));
  vec3 color = mix(.80*clayWhite,ring,front*clayDisc(r,iris,aa));
  float shine = clayDisc(length(q-iris*vec2(-.31,.38)),.005*(1.0+.78*claySurface.y),aa);
  light += vec3(1.0,.97,.90)*front*vEyeMix*shine*(1.0+claySurface.x)*1.65;
  return color;
}`

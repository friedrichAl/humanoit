import {spectralGain} from '../skin/spectrum.js'
import {skinDefaults} from '../skin/parameters.js'
import {bindEyes,eyeFragment,eyeVertex} from './clay-eyes.js'
import {Color} from 'three'

const skin=new Color('#d9754d'),brow=new Color('#43281f')
const nose=new Color('#cf593e')

// v1.5 bakes the sclera, iris, cheeks and nose into one atlas. Use the
// undeformed sculpt for masks so paint follows the feature and jaw controls.
const paint=`
varying vec3 vClayRest;
uniform vec3 claySkin, clayNose, clayLip, clayCheek, clayLid;
uniform vec3 clayLowerLip;
uniform float lipGloss, lipLowerMix, clayOpening;
// The cavity turns away from the viewer at oblique angles. Shade the
// exposed inner seam in rest space, never the external vermilion.
float innerLip(vec3 p){
  float depth=p.z+2.36*p.x*p.x;
  float seam=abs(p.y-.302-.42*p.x*p.x);
  return clayOpening*(1.0-smoothstep(.012,.037,seam))*(1.0-smoothstep(.078,.119,abs(p.x)))
    *smoothstep(.21,.28,p.z)*(1.0-smoothstep(.333,.358,depth));
}
float clayLipMask(vec3 p){
  vec2 uv=vec2(p.x/.174,(p.y-.302-.42*p.x*p.x)/.032);
  return (1.0-smoothstep(.54,1.12,dot(uv,uv)))*smoothstep(.245,.302,p.z);
}
uniform float lipStrength, cheekStrength, lidStrength;
uniform float claySun, clayMottle, clayGrain, clayFreckleSize, clayFreckleDepth;
uniform float clayBlush, clayRoughness, clayWrinkles, clayBags, clayFreckles;
float crease(float d){
  return .27*(1.0-smoothstep(.0,.005,abs(d)))-.11*(1.0-smoothstep(.0,.005,abs(d+.005)));
}
vec3 paintClay(vec3 base){
  if(claySun == 0.0 && clayGrain == 0.0 && clayMottle == 0.0 && claySkin == vec3(1.0) && clayNose == vec3(1.0) && clayBlush == 0.0 &&
     clayWrinkles == 0.0 && clayBags == 0.0 && clayFreckles + lipStrength + cheekStrength + lidStrength == 0.0) return base;
  vec3 p = vClayRest;
  p.x = abs(p.x - .002);
  vec2 eye = p.xy - vec2(.100, .596);
  float socket = (1.0 - smoothstep(.075, .093, length(eye))) * smoothstep(.21, .24, p.z);
  // The cream eye whites have considerably more green than the orange lids.
  float whiteMask = socket * smoothstep(.21, .37, base.g);
  float noseMask = smoothstep(.354, .390, p.z) * smoothstep(.35, .39, p.y);
  float cheek = 1.0 - smoothstep(.15, 1.0, length((p - vec3(.213,.423,.31)) / vec3(.135,.127,.15)));
  vec3 tint = mix(claySkin, clayNose, noseMask);
  tint *= 1.0 + clayBlush * cheek * vec3(.06,-.58,-.28);
  float front = smoothstep(.10,.23,p.z);
  // Freckles and color variation use the undeformed position, not screen UVs.
  if(claySun > 0.0){
    float forehead = smoothstep(.64,.78,p.y)*(1.0-smoothstep(.85,.98,p.y));
    tint *= exp(-vec3(.29,.47,.68)*claySun*front*max(forehead,max(cheek,noseMask)));
  }
  if(clayMottle != 0.0){
    vec3 q = vClayRest*vec3(59.,81.,47.);
    float patchiness = sin(q.x+sin(q.y))*sin(q.z+q.y)+.45*sin(2.3*q.x-q.z);
    tint *= exp(vec3(.12,-.34,-.23)*clayMottle*.38*patchiness);
  }
  if(clayGrain > 0.0){
    vec3 cell = floor(vClayRest*570.);
    float noiseValue = fract(sin(dot(cell,vec3(12.9898,78.233,41.7)))*43758.5453);
    tint *= 1.0+clayGrain*.23*(noiseValue-.5);
  }
  if(clayWrinkles > 0.0){
    float h = p.y + .48*p.x*p.x + .003*sin(39.0*vClayRest.x);
    float lines = (crease(h-.827)+.82*crease(h-.862)+.55*crease(h-.893))*(1.0-smoothstep(.065,.192,p.x));
    float corner = eye.x-.085;
    lines += smoothstep(.0,.022,corner)*(1.0-smoothstep(.035,.092,corner))
             *(crease(eye.y+.49*corner+.012)+crease(eye.y-.23*corner)+.65*crease(eye.y+.91*corner+.025));
    float smile = p.x-.10-.65*(.43-p.y)+2.1*(.43-p.y)*(.43-p.y);
    lines += .72*crease(smile)*smoothstep(.254,.321,p.y)*(1.0-smoothstep(.365,.424,p.y));
    tint *= 1.0 - front*clayWrinkles*lines;
  }
  float bag = length(eye*vec2(1.0,1.08))-.112;
  tint *= 1.0-front*clayBags*(1.0-smoothstep(.49,.54,p.y))*(crease(bag)+.14*(1.0-smoothstep(.0,.026,abs(bag))));
  if(clayFreckles > 0.0){
    vec2 q = vClayRest.xy*43.0/clayFreckleSize;
    vec2 cell = floor(q);
    vec2 jitter = fract(sin(vec2(dot(cell,vec2(43.1,77.3)),dot(cell,vec2(65.7,9.3))))*4357.8);
    float dotSize = .09+.13*jitter.x;
    float speck = 1.0-smoothstep(dotSize-.05,dotSize+.04,length(fract(q)-.2-.6*jitter));
    tint *= 1.0-min(.95,.57*clayFreckleDepth*clayFreckles)*speck*cheek;
  }
  vec3 color = base * mix(tint, vec3(1.0), whiteMask);
  // Preserve atlas shading in the lip seam, and keep pigment off the
  // mouth interior, nose, eye whites and back of the head.
  float relief = clamp(base.r/.68, .0, 1.3);
  float rim = clayLipMask(p);
  float lid = (1.0-smoothstep(.078,.112,length(eye)))*smoothstep(.015,.063,eye.y);
  color = mix(color,clayCheek*relief,cheekStrength*cheek*front*(1.0-noseMask));
  float lower = 1.0-smoothstep(-.006,.006,p.y-.302-.42*p.x*p.x);
  color = mix(color,mix(clayLip,clayLowerLip,lower*lipLowerMix)*relief,lipStrength*rim);
  color = mix(color,clayLid*relief,lidStrength*lid*front*(1.0-whiteMask));
  return clamp(color, 0.0, 1.0);
}`

function paintSkull(material,uniforms){
  material.customProgramCacheKey=()=>'clay-v15-paint-7'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='attribute vec3 clayRest; varying vec3 vClayRest;\n'+eyeVertex+'\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvClayRest = clayRest; claySmoothEye(transformed);')
    shader.fragmentShader=eyeFragment+paint+'\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\nif(vGlobe > -.5) diffuseColor.rgb = vGlobe > .5 ? mix(diffuseColor.rgb,clayEye(vClayRest,totalEmissiveRadiance),vEyeMix) : paintClay(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(vGlobe > -.5) roughnessFactor = vGlobe > .5 ? mix(roughnessFactor,.39-.32*claySurface.z,vEyeMix) : clamp(roughnessFactor + .45 * clayRoughness - .52*lipGloss*clayLipMask(vClayRest), 0.0, 1.0);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(vGlobe > .5){
          normal = normalize(mix(normal,normalize(vGlobeNormal),vEyeMix));
          nonPerturbedNormal = normal;
          metalnessFactor *= 1.0-vEyeMix;
        }`)
      .replace('#include <opaque_fragment>',`if(vGlobe > .5) outgoingLight += totalSpecular*claySurface.z;
        if(clayOpening>0.0) outgoingLight=mix(outgoingLight,vec3(.064,.008,.012),innerLip(vClayRest));
        #include <opaque_fragment>`)
  }
}

// Caller owns a private skull geometry and disposes it with the rig. The
// material clones own neither that geometry nor the template's textures.
export function bindPaint(root){
  const uniforms={
    clayOpening:{value:0},clayLowerLip:{value:new Color()},lipLowerMix:{value:0},lipGloss:{value:0},
    clayLip:{value:new Color()},clayCheek:{value:new Color()},clayLid:{value:new Color()},
    lipStrength:{value:0},cheekStrength:{value:0},lidStrength:{value:0},
    claySkin:{value:new Color()},clayNose:{value:new Color()},
    claySun:{value:0},clayMottle:{value:0},clayGrain:{value:0},clayFreckleSize:{value:1},clayFreckleDepth:{value:1},
    clayBlush:{value:0},clayRoughness:{value:0},clayWrinkles:{value:0},clayBags:{value:0},clayFreckles:{value:0}
  }
  let eyes
  const parts=[]
  root.traverse(mesh=>{
    if(!mesh.isMesh)return
    const name=mesh.userData.name||mesh.name
    if(!/^(Skull$|Eyebrow|Eyelid|LowerLid|Lid crease)/.test(name))return
    const source=mesh.material,material=source.clone()
    mesh.material=material
    if(name==='Skull'){
      mesh.geometry.setAttribute('clayRest',mesh.geometry.attributes.position.clone())
      eyes=bindEyes(mesh,uniforms)
      paintSkull(material,uniforms)
    }
    parts.push({name,source,material})
  })
  const browTint=new Color()
  function ratio(out,value,base){
    out.set(value??base)
    return out.setRGB(out.r/base.r,out.g/base.g,out.b/base.b)
  }
  function update(d={},gaze,jaw=0){
    uniforms.clayOpening.value=Math.min(1,jaw*3)
    const pigment={...skinDefaults,...d}
    const skinTint=ratio(uniforms.claySkin.value,d.skin,skin)
    ratio(browTint,d.browColor,brow)
    const noseTint=ratio(uniforms.clayNose.value,d.noseColor,nose)
    const gain=spectralGain(pigment,skinTint.r*skin.r)
    const saturation=pigment.skinSaturation/100
    for(const [tint,base] of [[skinTint,skin],[noseTint,nose]]){
      const r=tint.r*base.r*gain[0],g=tint.g*base.g*gain[1],b=tint.b*base.b*gain[2]
      const gray=(.2126*r+.7152*g+.0722*b)*(1-saturation)
      tint.setRGB(Math.max(0,gray+r*saturation)/base.r,Math.max(0,gray+g*saturation)/base.g,Math.max(0,gray+b*saturation)/base.b)
    }
    uniforms.claySun.value=pigment.skinSun/100
    uniforms.clayGrain.value=pigment.skinGrain/100
    uniforms.clayMottle.value=(pigment.skinMottle-skinDefaults.skinMottle)/100
    uniforms.clayFreckleSize.value=pigment.skinFreckleSize/100
    uniforms.clayFreckleDepth.value=pigment.skinFreckleDark/skinDefaults.skinFreckleDark
    uniforms.clayLip.value.set(d.lipTint)
    uniforms.clayLowerLip.value.set(d.lipLowerColor)
    uniforms.lipLowerMix.value=d.lipLowerMix??0
    uniforms.lipGloss.value=d.lipGloss??0
    uniforms.clayCheek.value.set(d.cheekTint)
    uniforms.clayLid.value.set(d.lidTint)
    uniforms.lipStrength.value=d.lipStrength??0
    uniforms.cheekStrength.value=d.cheekStrength??0
    uniforms.lidStrength.value=d.lidStrength??0
    eyes.update(d,gaze)
    uniforms.clayWrinkles.value=d.wrinkles??0
    uniforms.clayBags.value=d.bags??0
    uniforms.clayFreckles.value=d.freckles??0
    uniforms.clayBlush.value=d.blush??0
    uniforms.clayRoughness.value=d.roughness??0
    for(const {name,source,material} of parts){
      if(name==='Skull')material.normalScale.copy(source.normalScale).multiplyScalar(d.texture??1)
      else{
        material.color.copy(source.color).multiply(name.startsWith('Eyebrow')?browTint:skinTint)
        if(/^(Eyelid|LowerLid)/.test(name))material.color.lerp(uniforms.clayLid.value,uniforms.lidStrength.value)
        material.roughness=Math.max(0,Math.min(1,source.roughness+.45*uniforms.clayRoughness.value))
      }
    }
  }
  return {update,dispose(){eyes.dispose();for(const {material} of parts)material.dispose()}}
}

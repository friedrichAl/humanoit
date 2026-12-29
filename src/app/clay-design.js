import {groomFlags} from './clay-groom.js'
import {complexionGroup,skinFlags} from './clay-skin.js'
import {mouthFlags} from './clay-mouth.js'
import {orbitFlags} from './clay-orbit.js'
import {toothGroups} from './clay-tooth-fields.js'
import {lashGroups} from './clay-lash-fields.js'
import {hairGroups} from './clay-hair-fields.js'
import {beardGroups} from './clay-beard-fields.js'
import {detailGroups} from './clay-detail-fields.js'

// Signed offsets are relative to the approved sculpt. Paired controls always
// store both sides; linking is an editing preference, not part of a recipe.
const slider=(id,label,paired=false)=>({id,label,paired,min:-1,max:1,step:.01,default:0})
const color=(id,label,value)=>({id,label,color:true,default:value})
function group(label,prefix,fields,paired=false){
  return {label,controls:Object.entries(fields).map(([key,title])=>slider(prefix+key,title,paired))}
}
export const designGroups=[
  {label:'Skin',controls:[color('skin','Skin color','#d9754d'),slider('roughness','Roughness'),
    {...slider('texture','Clay texture'),min:0,max:2,default:1},slider('blush','Blush')]},
  group('Head','head',{Width:'Width',Height:'Height',Depth:'Depth',Forehead:'Forehead',Chin:'Chin',Jaw:'Jaw width',Cheeks:'Cheek fullness'}),
  group('Eyes','eye',{Size:'Eye size',Spacing:'Spacing',Height:'Eye height',Depth:'Depth',Tilt:'Tilt',Pupil:'Pupil size'},true),
  group('Eyebrows','brow',{Thickness:'Thickness',Taper:'Tail taper',Depth:'Projection',Length:'Length',Arch:'Curvature',Spacing:'Spacing',Height:'Height',Tilt:'Rotation'},true),
  group('Nose','nose',{Size:'Size',Width:'Width',Height:'Height',Depth:'Projection',X:'Horizontal position',Y:'Vertical position'}),
  group('Mouth','mouth',{Width:'Width',Height:'Height',X:'Horizontal position',Y:'Vertical position',Curve:'Curvature',Depth:'Projection',Upper:'Upper lip fullness',Lower:'Lower lip fullness'}),
  group('Ears','ear',{Size:'Size',Spacing:'Spacing',Height:'Height',Depth:'Protrusion',Tilt:'Rotation'},true)
]
designGroups[2].controls.unshift(color('iris','Iris color','#482414'))
designGroups[3].controls.unshift(color('browColor','Brow color','#43281f'))
designGroups[4].controls.unshift(color('noseColor','Nose color','#cf593e'))
export const ageStops=[[7,'Child'],[15,'Teen'],[30,'Adult'],[52,'Midlife'],[78,'Elder']]
export const presentationStops=[[-1,'Feminine'],[0,'Neutral'],[1,'Masculine']]
const amount=(id,label)=>({...slider(id,label),min:0})
export const makeupGroup={label:'Makeup',controls:[
  ['lip','Lip','#a52e45'],['cheek','Cheek','#de5062'],['lid','Lid','#754670']
].flatMap(([id,label,tint])=>[color(id+'Tint',label+' tint',tint),amount(id+'Strength',label+' strength')])}
makeupGroup.controls.push(color('lipLowerColor','Lower lip color','#af565f'),amount('lipLowerMix','Lower lip mix'),amount('lipGloss','Lip gloss'))
designGroups[0].controls.unshift({id:'skinSource',label:'Head color',default:'custom',
  options:[['custom','Custom'],['body','Match body base color']]})
designGroups.unshift({label:'Identity',controls:[
  {...slider('presentation','Gender presentation'),default:-1},
  {id:'age',label:'Age',min:5,max:90,step:1,default:30,unit:'yr'}
]})
designGroups[1].controls.push(slider('wrinkles','Wrinkles'),slider('bags','Under-eye folds'),amount('freckles','Freckles'))
designGroups[2].controls.push(slider('ridge','Brow ridge'),slider('hollow','Cheek definition'))
designGroups.splice(2,0,complexionGroup,...hairGroups,...beardGroups,makeupGroup,...detailGroups)
export const shapeGroups=designGroups.slice()
const eyeBase=shapeGroups.find(g=>g.label==='Eyes').controls
const flag=id=>({...amount(id,id),step:1,flag:true})
const eyeExtras=[flag('irisSplit'),{...color('irisColor','Iris color','#482414'),paired:true},
  slider('irisSize','Iris diameter',true),slider('eyeAperture','Lid opening',true),
  {...amount('eyeUpper','Upper lid drop'),paired:true},{...amount('eyeLower','Lower lid rise'),paired:true},
  color('sclera','Sclera color','#fff4de'),
  slider('eyeGlint','Highlight strength'),slider('eyeGlintSize','Highlight size'),slider('eyeGloss','Gloss'),
  flag('gazeCamera'),{...flag('nativePupil'),paired:true}]
export const clayEyeFields=[...eyeBase,...eyeExtras]
designGroups.push(...toothGroups,...lashGroups,{label:'Eye details',controls:eyeExtras},{label:'Native links',controls:[...orbitFlags,...mouthFlags,...skinFlags,...groomFlags].map(flag)})
const fields=designGroups.flatMap(g=>g.controls.flatMap(c=>(c.paired?['.L','.R']:['']).map(side=>[c.id+side,c])))
export function designValues(source){
  return Object.fromEntries(fields.map(([key,c])=>{
    const v=source?.[key]??(key==='mouthUpper'||key==='mouthLower'?source?.mouthLip:undefined)
    if(c.flag)return [key,v===1?1:0]
    if(c.color)return [key,typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():c.default]
    if(c.options)return [key,c.options.some(([id])=>id===v)?v:c.default]
    return [key,Number.isFinite(v)?Math.max(c.min,Math.min(c.max,key==='age'?Math.round(v):v)):c.default]
  }))
}

// Never bake presets into manual offsets. The original v1.5 sculpt is the
// feminine adult endpoint, including for recipes that predate these fields.
export function effectiveDesign(source){
  const d=designValues(source)
  const young=Math.max(0,(30-d.age)/25)**1.55,old=Math.max(0,(d.age-30)/60)
  const m=(d.presentation+1)*.5*(1-.65*young)
  const offsets={
    headWidth:.34*m+.42*young-.15*old,headHeight:.34*m-.64*young+.12*old,
    headJaw:.93*m-.74*young+.28*old,headChin:.72*m-.72*young+.31*old,
    headCheeks:.76*young-.35*m-.55*old,headForehead:.54*young-.5*m,
    ridge:.84*m-.32*young,hollow:.44*m+.66*old-.4*young,
    eyeSize:.94*young-.32*m-.39*old,eyeHeight:-.72*young-.15*old,
    eyeSpacing:.28*young+.17*m,eyePupil:.52*young-.21*old,
    browThickness:.9*m-.44*young-.42*old,browLength:.42*m-.23*young,
    browHeight:-.43*m-.41*young-.3*old,browArch:-.44*m+.23*young,
    earSize:.76*old+.27*young,earHeight:-.48*old,
    noseSize:.28*m-.89*young+.5*old,noseWidth:.36*m,noseY:-.51*young-.42*old,
    noseDepth:.4*m-.4*young+.31*old,mouthWidth:.43*m-.61*young,
    mouthY:.49*young-.24*old,mouthUpper:-.48*m-.68*old,mouthLower:-.48*m-.68*old,mouthCurve:-.54*old,
    wrinkles:old**1.35,bags:old,texture:.43*old-.24*young,roughness:.24*old,blush:.25*young
  }
  for(const [key,c] of fields){
    const offset=offsets[c.id]
    if(offset)d[key]=Math.max(c.min,Math.min(c.max,d[key]+offset))
  }
  d.sag=old
  d.wrinkles=Math.max(0,d.wrinkles);d.bags=Math.max(0,d.bags)
  return d
}

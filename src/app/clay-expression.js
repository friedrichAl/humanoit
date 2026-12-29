import {allExpressionPresets,expressions} from '../head/catalog.js'
import {articulation,expressionExtras,clayValues} from './clay-controls.js'
import {isClayV2} from './clay-guard.js'

// Clay IDs are now only the sculpt / local pose-library interchange format.
export const pairedEyes=expressions.filter(c=>['blink','squint'].includes(c.id))
const sides=['L','R']
const channels={JawOpen:'jawOpen',Smile:'smile',Frown:'frown'}
for(const side of sides)for(const name of ['Blink','Squint','Corner','BrowLift','BrowTilt'])
  channels[name+'.'+side]=name[0].toLowerCase()+name.slice(1)+side
const groups={
  Blink:['blink'],Squint:['squint'],Brow:['procerus','browRaise','browInner','browOuter','browDown',...sides.flatMap(s=>['frontalMedial','frontalLateral','depressorBrow','corrugator'].map(k=>k+s))],
  Mouth:[],JawOpen:[]
}
const group=id=>id.startsWith('Brow')?'Brow':/^(Smile|Frown|Corner)/.test(id)?'Mouth':id.split('.')[0]
const rawGroups={Blink:/^eyeBlink[LR]$/,Squint:/^eyeSquintInner[LR]$/,Brow:/^brow(RaiseIn|RaiseOuter|Down)[LR]$/,
  Mouth:/^mouthCorner(Pull|Depress)[LR]$/,JawOpen:/^jawOpen$/}
const muscles={widen:['eyeWiden'],cheekRaise:['eyeCheekRaise'],upperLip:['mouthUpperLipRaise'],lowerLip:['mouthLowerLipDepress'],stretch:['mouthStretch'],puff:['mouthCheekBlow'],
  purse:['mouthLipsPurseU','mouthLipsPurseD'],funnel:['mouthFunnelU','mouthFunnelD']}
for(const {id} of [...expressionExtras,...articulation]){
  channels[id]=id
  groups[id]=[]
  rawGroups[id]=muscles[id]?new RegExp('^('+muscles[id].join('|')+')[LR]$'):
    id==='lipContact'?/^mouthLipsSticky[LR]Ph[12]$/:id==='jawShift'?/^jaw(Left|Right)$/:/^jawFwd$/
}
const rawName=k=>k.replace(/^CTRL_expressions\./,'')
const values=head=>typeof head?.expression==='string'?allExpressionPresets[head.expression]?.values??{}:head?.expression??{}
const number=v=>Number.isFinite(v)?v:0

// A live or cached clip supplies absolute eye channels, not offsets to
// add to the saved gaze. Unchanged axes keep the authored direction.
export function clayGaze(head){
  const names=head?.layout?.rawNames
  if(!head?.baseRaw||!head.raw||!names)return head?.gaze
  const gaze={...head.gaze}
  for(const [axis,positive,negative] of [['lookX','Right','Left'],['lookY','Up','Down']]){
    let sum=0,count=0,changed=false
    for(const side of sides){
      const hi=names.indexOf('eyeLook'+positive+side),lo=names.indexOf('eyeLook'+negative+side)
      if(hi<0||lo<0)continue
      const value=head.raw[hi]-head.raw[lo]
      if(Math.abs(value-(head.baseRaw[hi]-head.baseRaw[lo]))>1e-5)changed=true
      sum+=value;count++
    }
    if(changed)gaze[axis]=sum/count
  }
  return gaze
}

export function clayPose(head){
  const e=values(head),v=k=>number(e[k]),raw={}
  for(const [k,x] of Object.entries(head?.rawExpression??{}))if(Number.isFinite(x))raw[rawName(k)]=Math.min(1,Math.max(0,x))
  // Motion playback replaces raw samples. Only changed channels override
  // the fitted expression; unchanged samples retain signed sculpt controls.
  if(head?.baseRaw&&head.raw&&head.layout?.rawNames){
    head.layout.rawNames.forEach((name,i)=>{
      if(Math.abs(head.raw[i]-head.baseRaw[i])>1e-5)raw[name]=head.raw[i]
    })
  }
  const p={JawOpen:raw.jawOpen??v('jawOpen'),Smile:v('smile'),Frown:v('frown')}
  for(const [id,names] of Object.entries(muscles)){
    const samples=names.flatMap(name=>sides.map(side=>raw[name+side]??v(id)))
    p[id]=samples.reduce((a,b)=>a+b,0)/samples.length
  }
  p.jawShift=(raw.jawLeft??Math.max(0,v('jawShift')))-(raw.jawRight??Math.max(0,-v('jawShift')))
  p.jawFwd=raw.jawFwd??v('jawFwd')
  const contact=Math.min(.63,2.5*p.JawOpen)
  p.lipContact=v('lipContact')
  if(contact){
    const sticky=sides.map(s=>{
      const key='mouthLipsSticky'+s+'Ph'
      if(raw[key+'1']!=null)return raw[key+'1']/(.63*contact)
      if(raw[key+'2']!=null)return raw[key+'2']/(.74*contact)
      return v('lipContact')
    })
    p.lipContact=(sticky[0]+sticky[1])/2
  }
  for(const s of sides){
    p['Blink.'+s]=raw['eyeBlink'+s]??(v('blink')+v('blink'+s))
    p['Squint.'+s]=raw['eyeSquintInner'+s]??(v('squint')+v('squint'+s))
    const inner=raw['browRaiseIn'+s]??(v('browRaise')+v('browInner')+v('frontalMedial'+s))
    const outer=raw['browRaiseOuter'+s]??(v('browRaise')+v('browOuter')+v('frontalLateral'+s))
    const down=raw['browDown'+s]??(v('browDown')+v('depressorBrow'+s)+.5*v('corrugator'+s))
    p['BrowLift.'+s]=v('browLift'+s)+(inner+outer)/2-down
    p['BrowTilt.'+s]=v('browTilt'+s)+outer-inner
    const corner=v('corner'+s)
    const action=corner>0?'Pull':'Depress'
    p['Corner.'+s]=raw['mouthCorner'+action+s]===undefined?corner:0
  }
  // A raw animation can drive the two corners independently. Factor out
  // their common movement so a symmetric smile still drives the whole mouth.
  for(const [key,action,sign] of [['Smile','Pull',1],['Frown','Depress',-1]]){
    const [l,r]=sides.map(s=>raw['mouthCorner'+action+s]??p[key])
    p[key]=Math.min(l,r)
    p['Corner.L']+=sign*(l-p[key]);p['Corner.R']+=sign*(r-p[key])
  }
  return clayValues(p)
}

function replaceGroups(head,selected,source){
  const e=head.expression={...values(head)},saved=values(source)
  for(const g of selected){
    const keys=[...groups[g],...Object.keys(channels).filter(id=>group(id)===g).map(id=>channels[id])]
    for(const key of keys){
      if(Object.hasOwn(saved,key))e[key]=saved[key]
      else delete e[key]
    }
    for(const key of Object.keys(head.rawExpression??{}))if(rawGroups[g].test(rawName(key)))delete head.rawExpression[key]
    for(const [key,x] of Object.entries(source?.rawExpression??{}))if(rawGroups[g].test(rawName(key)))(head.rawExpression??={})[key]=x
  }
}

export function claySliderValue(s,id){
  if(id==='blink'||id==='squint')return number(values(s.head)[id])
  return clayPose(s.head)[id]
}

export function setClayPose(s,pose,id){
  const head=s.head??={},selected=id?[group(id)]:Object.keys(groups)
  const pair=pairedEyes.find(c=>c.id===id)
  if(pair){
    replaceGroups(head,[id==='blink'?'Blink':'Squint'])
    head.expression[id]=Math.min(1,Math.max(0,number(pose)))
    return
  }
  const p=clayValues(id?{...clayPose(head),[id]:pose}:pose)
  writeGroups(head,selected,p)
  delete s.look?.clayControls
}

function writeGroups(head,selected,p){
  replaceGroups(head,selected)
  for(const [key,native] of Object.entries(channels))if(selected.includes(group(key))&&p[key])head.expression[native]=p[key]
}

// A retained speech frame must not flatten the authored brow, gaze or cheek rig.
const speechGroups=['JawOpen','Mouth',...articulation.map(c=>c.id)]
export function setSpeechPose(head,pose,blink){
  writeGroups(head,blink?[...speechGroups,'Blink']:speechGroups,pose)
}

export function setNativePose(s,id){
  const preset=allExpressionPresets[id]
  if(!preset)return
  setClayPose(s,{})
  Object.assign(s.head.expression,preset.values)
}

export function migrateClayPose(s){
  if(!isClayV2(s.look)||!s.look.clayControls)return
  const p=clayValues(s.look.clayControls)
  const head=s.head??={}
  const legacy=Object.keys(channels).filter(key=>key!==channels[key]||p[key]!==0)
  replaceGroups(head,new Set(legacy.map(group)))
  for(const key of legacy)if(p[key])head.expression[channels[key]]=p[key]
  delete s.look.clayControls
}

export function restoreClayPose(s,base,eyes){
  const saved={look:{...base.look,clayFace:true,clayV15:true},head:structuredClone(base.head??{})}
  migrateClayPose(saved)
  replaceGroups(s.head??={},eyes?['Blink','Squint']:Object.keys(groups),saved.head)
}

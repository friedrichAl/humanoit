import {allExpressionPresets} from '../head/catalog.js'
import {clayPose,setClayPose,setNativePose} from './clay-expression.js'
import {clayValues} from './clay-controls.js'
import {expressions,mixPoses,poseAmount} from './clay-pose-values.js'
import {attr,button,div,h,info,pressed,row,select,slider,titleRow,tool} from './ui.js'

const storageKey='humanoit.clay-v15.poses.v1'
function savedPoses(){
  const list=JSON.parse(localStorage.getItem(storageKey)||'[]')
  if(!Array.isArray(list)||list.some(p=>!p||typeof p.name!=='string'||!p.name.trim()||
    !p.pose||typeof p.pose!=='object'||Array.isArray(p.pose)))throw Error('Invalid pose list')
  return list
}

export function poseTools(ctx){
  const current=()=>clayPose(ctx.s.head)
  const apply=(pose,phase='commit')=>ctx.edit(s=>setClayPose(s,pose),phase)
  const shortcuts=div('choose wrap')
  for(const [label,pose] of Object.entries(expressions)){
    if(label==='Neutral')continue
    const b=button(label,()=>apply(pose))
    ctx.watch(()=>pressed(b,poseAmount(pose,pose,current())===0))
    shortcuts.append(b)
  }
  const native=div('choose wrap')
  for(const [id,{label}] of Object.entries(allExpressionPresets)){
    if(id==='neutral')continue
    native.append(button(label,()=>ctx.edit(s=>setNativePose(s,id))))
  }
  let saved
  try{saved=savedPoses()}catch{saved=null}
  const poses=new Map(Object.entries(expressions))
  for(const p of saved||[])poses.set('Saved · '+p.name,p.pose)
  const keys=[...poses.keys()]
  let a=poses.has(ctx.clayFrom)?ctx.clayFrom:'Neutral',b=poses.has(ctx.clayTo)?ctx.clayTo:'Joy'
  const endpoint=(label,key,change)=>row(label,select(label,keys,key,v=>{change(v);ctx.refresh()}))
  const from=endpoint('From',a,v=>ctx.clayFrom=a=v),to=endpoint('To',b,v=>ctx.clayTo=b=v)
  let amount
  const refresh=()=>{amount=poseAmount(poses.get(a),poses.get(b),current())}
  ctx.watch(refresh)
  const blend=slider(ctx,{label:'Blend',min:0,max:100,step:1,unit:'%'},()=>100*(amount??0),
    (v,phase)=>apply(mixPoses(poses.get(a),poses.get(b),v/100),phase),{actual:()=>amount===null?'Custom':''})
  function library(){
    if(!saved)return info('Browser pose storage unavailable. Built-in poses still work.')
    const name=attr(h('input'),{type:'text',maxlength:60,placeholder:'Pose name','aria-label':'Pose name'})
    let selected=saved.find(p=>p.name===ctx.clayPoseName)
    name.value=selected?.name||''
    function store(remove){
      const key=remove?selected?.name:name.value.trim()
      if(!key)return ctx.notify('Enter a pose name.',true)
      try{
        const list=savedPoses()
        if((remove||list.some(p=>p.name===key))&&!window.confirm(`${remove?'Delete':'Replace'} pose “${key}”?`))return
        const next=list.filter(p=>p.name!==key)
        if(!remove)next.push({name:key,pose:clayValues(current())})
        localStorage.setItem(storageKey,JSON.stringify(next))
      }catch{return ctx.notify('Could not update saved poses. Check browser storage.',true)}
      ctx.clayPoseName=remove?'':key
      ctx.panel(true)
    }
    const load=button('Apply',()=>apply(selected.pose),'','secondary'),del=tool('Trash2','Delete pose',()=>store(true))
    load.disabled=del.disabled=!selected
    const picker=select('Saved poses',[['','Choose pose…'],...saved.map(p=>p.name)],name.value,key=>{
      selected=saved.find(p=>p.name===key);ctx.clayPoseName=name.value=key
      load.disabled=del.disabled=!selected
    })
    return div('stack',div('clay-preset',name,button('Save pose',()=>store(false),'Save','secondary')),
      saved.length?div('clay-preset',picker,load,del):null,info('Saved in this browser. Projects keep the active expression, not the pose library.'))
  }
  return div('stack clay-design',titleRow('Humanoit poses'),native,titleRow('Clay poses'),shortcuts,library(),titleRow('Pose mixer'),from,to,blend,
    info('Move Blend from 0% to 100% to replace the current expression. Design and gaze stay unchanged.'),
    titleRow('Fine tune'),info('Left and right are the character’s own. Negative corner values lower the mouth; positive values lift it.'))
}

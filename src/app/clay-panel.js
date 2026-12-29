import {groomControl,groomValues,editGroom} from './clay-groom.js'
import {skinControl,skinOffsets,editSkin} from './clay-skin.js'
import {mouthControl,mouthValues,editMouth} from './clay-mouth.js'
import {editOrbit,orbitValues,orbitControl} from './clay-orbit.js'
import {pupilOffsets,setPupil} from './clay-pupils.js'
import {shapeGroups,designValues,ageStops,presentationStops} from './clay-design.js'
import {attr,button,choose,div,h,info,pressed,row,section,select,slider,span,titleRow,tool} from './ui.js'
import {clayPreset,applyClayPreset} from './clay-presets.js'
import './clay-panel.css'

const storageKey='humanoit.clay-v15.designs.v1'

function presets(ctx,apply){
  // Re-read before changing the list so another tab's new presets survive.
  function read(){
    const list=JSON.parse(localStorage.getItem(storageKey)||'[]')
    if(!Array.isArray(list)||list.some(p=>!p||typeof p.name!=='string'||!p.design||typeof p.design!=='object'))
      throw Error('Invalid clay preset list')
    return list
  }
  let list
  try{list=read()}catch{return info('Local clay presets unavailable. You can still edit this design.')}
  const name=attr(h('input'),{type:'text',maxlength:60,placeholder:'Preset name','aria-label':'Clay preset name'})
  let selected=list.find(p=>p.name===ctx.clayPreset)
  name.value=selected?.name||''
  function update(remove){
    const key=remove?selected?.name:name.value.trim()
    if(!key)return ctx.notify('Enter a preset name.',true)
    try{
      const latest=read()
      if((remove||latest.some(p=>p.name===key))&&!window.confirm(`${remove?'Delete':'Replace'} clay preset “${key}”?`))return
      const next=latest.filter(p=>p.name!==key)
      if(!remove)next.push({name:key,...clayPreset(ctx.s)})
      localStorage.setItem(storageKey,JSON.stringify(next))
    }catch{return ctx.notify('Could not update local clay presets. Check browser storage.',true)}
    ctx.clayPreset=remove?'':key
    ctx.panel(true)
  }
  const save=button('Save preset',()=>update(false),'Save','secondary')
  const load=button('Load',()=>{
    try{apply(selected)}catch{ctx.notify('Invalid clay preset.',true)}
  },'','secondary')
  const del=tool('Trash2','Delete clay preset',()=>update(true))
  load.disabled=del.disabled=!selected
  const picker=select('Local clay presets',[['','Choose preset…'],...list.map(p=>[p.name,p.name])],name.value,key=>{
    selected=list.find(p=>p.name===key)
    ctx.clayPreset=name.value=key
    load.disabled=del.disabled=!selected
  })
  return div('stack',div('clay-preset',name,save),list.length?div('clay-preset',picker,load,del):null,
    info('Design only · saved in this browser. Expressions stay separate.'))
}

export function clayDesignPanel(ctx,rig){
  const apply=preset=>ctx.edit(s=>applyClayPreset(s,preset))
  const reset=button('Reset design',()=>apply({design:{}}),'RotateCcw','secondary')
  const side=ctx.claySide??'both'
  const sides=choose('Edit paired features',[['both','Both'],['L','Left'],['R','Right']],side,id=>{
    ctx.claySide=id;ctx.panel(true)
  })
  sides.title='Character’s left and right. Both sets the same value on each side.'
  return div('param-body clay-design',div('pad stack',rig,titleRow('Clay Character Editor v2',reset),sides),
    section(ctx,'Local presets',presets(ctx,apply),false,null,'clay'),
    shapeGroups.map(({label,controls},i)=>section(ctx,label,[...controls.map(c=>clayControl(ctx,c,label,side)),
      i===0?info('Stylized head proportions only. Feature sliders add to this base. Feminine at 30 restores the v1.5 base.'):null],i===0,null,'clay')))
}

export function clayControl(ctx,c,group,side='both'){
  const keys=c.paired?(side==='both'?['L','R']:[side]).map(s=>c.id+'.'+s):[c.id]
  const read=s=>{
    if(groomControl(c.id))return [groomValues(s.look)[c.id]??s.look.clayDesign?.[c.id]??c.default]
    if(skinControl(c.id))return [skinOffsets(s.look)[c.id]??s.look.clayDesign?.[c.id]??c.default]
    if(mouthControl(c.id))return [mouthValues(s.look,s.head?.values)[c.id]??s.look.clayDesign?.[c.id]??c.default]
    const source=c.id==='eyePupil'?pupilOffsets(s.look):orbitControl(c.id)?
      {...s.look.clayDesign,...orbitValues(s.look,s.head?.values)}:s.look.clayDesign
    return keys.map(k=>source?.[k]??c.default)
  }
  const write=(values,phase)=>ctx.edit(s=>{
    const design=s.look.clayDesign??=designValues({})
    if(groomControl(c.id))return editGroom(s.look,c.id,values[0])
    if(skinControl(c.id))return editSkin(s.look,c.id,values[0])
    if(mouthControl(c.id))return editMouth(s,c.id,values[0])
    const patch=Object.fromEntries(keys.map((k,i)=>[k,values[i]]))
    if(c.id==='iris')patch.irisSplit=0
    if(orbitControl(c.id))return editOrbit(s,patch)
    keys.forEach((k,i)=>{
      if(c.id==='eyePupil')setPupil(s,k.at(-1),values[i])
      else design[k]=values[i]
    })
  },phase)
  const set=(v,phase)=>write(keys.map(()=>v),phase)
  const aria=c.color||c.label.startsWith('Eye ')?c.label:group+' '+c.label
  if(c.options){
    const field=select(aria,c.options,read(ctx.s)[0],v=>set(v,'commit'))
    ctx.watch(()=>{field.firstChild.value=read(ctx.s)[0]})
    const line=row(c.label,field);line.dataset.control=c.id
    return line
  }
  if(c.color){
    const input=attr(h('input'),{type:'color','aria-label':aria})
    const hex=span('clay-hex')
    const restore=tool('RotateCcw','Restore default '+aria,()=>set(c.default,'commit'))
    input.oninput=()=>set(input.value,'drag')
    input.onchange=()=>set(input.value,'end')
    ctx.watch(()=>{
      const [v]=read(ctx.s)
      const linked=c.id==='skin'&&ctx.s.look.clayDesign?.skinSource==='body'
      input.disabled=linked
      input.value=linked?ctx.s.look.skin:v
      hex.textContent=c.id==='iris'&&ctx.s.look.clayDesign?.irisSplit?'Split':input.value
      restore.disabled=linked||v===c.default&&!(c.id==='iris'&&ctx.s.look.clayDesign?.irisSplit)
    })
    return div('color-row clay-color',span('line-label',c.label),hex,input,restore)
  }
  // Selecting Both alone never changes an asymmetric design. Show the mean
  // until a new value is set; checkpoint reset restores each side separately.
  const range=slider(ctx,c,()=>{
    const [l,r=l]=read(ctx.s)
    return (l+r)/2
  },(v,phase)=>set(c.id==='age'?Math.round(v):v,phase),{aria,saved:read,restore:base=>write(read(base),'commit'),actual:()=>{
    const [l,r=l]=read(ctx.s)
    return l!==r?'Mixed':''
  }})
  const stops=c.id==='age'?ageStops:c.id==='presentation'?presentationStops:null
  if(!stops)return range
  const quick=choose(c.label+' presets',stops.map(([v,name])=>[String(v),name]),null,id=>set(+id,'commit'))
  ctx.watch(()=>{for(const b of quick.children)pressed(b,+b.dataset.id===read(ctx.s)[0])})
  return div('stack clay-stops',range,quick)
}

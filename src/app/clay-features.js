import {attr,button,choose,div,pressed,section,span,titleRow} from './ui.js'
import {clayControl} from './clay-panel.js'
import {designValues} from './clay-design.js'
import {toothGroups,toothRows} from './clay-tooth-fields.js'

function illustration(id){
  const icon=attr(span('clay-icon '+id),{'aria-hidden':true})
  if(id==='none'){icon.textContent='—';return icon}
  const n=toothRows(id)[0]
  for(let i=0;i<n;i++){
    const line=span('')
    icon.append(line)
  }
  return icon
}

function toothMap(ctx,style,group){
  const rows=toothRows(style),map=div('clay-arches'),slots=[]
  rows.forEach((count,index)=>{
    if(!count)return
    const arch=div('clay-arch'),row=index?'L':'U'
    for(let i=1;i<=count;i++){
      const slot=row+i
      slots.push(slot)
      const key=button(slot,()=>{ctx.claySlot=slot;ctx.panel(true)},'','secondary',(index?'Lower ':'Upper ')+i)
      key.dataset.slot=slot;arch.append(key)
    }
    map.append(arch)
  })
  if(!slots.length)return null
  const active=slots.includes(ctx.claySlot)?ctx.claySlot:slots[Math.floor(rows[0]/2)]
  for(const b of map.querySelectorAll('button'))pressed(b,b.dataset.slot===active)
  const fields=group.controls.filter(c=>c.id.startsWith('tooth'+active))
  const reset=button('Reset '+active,()=>ctx.edit(s=>{
    for(const c of fields)if(s.look.clayDesign)delete s.look.clayDesign[c.id]
  }),'RotateCcw','link')
  return section(ctx,group.label,[map,titleRow('Tooth '+active,reset),...fields.map(c=>clayControl(ctx,c,active))],true,null,'clay')
}

// Only the sculpt silhouette and local offsets have no native equivalent.
export function clayToothExtras(ctx){
  const [identity]=toothGroups,style=identity.controls.find(c=>c.options)
  const read=()=>designValues(ctx.s.look.clayDesign)
  const tiles=choose(style.label,style.options,null,id=>ctx.edit(s=>{
    s.look.clayDesign={...s.look.clayDesign,toothStyle:id,teeth:read().teeth||1}
  },'commit',{panel:true}),'clay-tiles tooth-tiles')
  for(const b of tiles.children)b.prepend(illustration(b.dataset.id))
  ctx.watch(()=>{
    const d=read()
    for(const b of tiles.children)pressed(b,b.dataset.id===d.toothStyle)
  })
  const panel=div('clay-features',div('pad stack',titleRow('Clay · '+style.label),tiles))
  const map=toothMap(ctx,read().toothStyle,toothGroups.at(-1))
  if(map){
    panel.append(...identity.controls.filter(c=>!c.options).map(c=>clayControl(ctx,c,identity.label)),map)
  }
  return panel
}

import {isClayV2} from './clay-guard.js'
import {channels,tiles,textureSlots,bitmap} from '../studio/overrides.js'
import {chestKeys,fabricKeys} from '../skin/texture-layers.js'
import {saveAsset} from './storage.js'
import {materialNav,materialPanel} from './material-panel.js'
import {inheritSource} from '../studio/material-slots.js'
import {attr,button,div,info,readFile,section,span,toggle,component,tool} from './ui.js'
import './texture-panel.css'

const label={BaseColor:'Base color',Roughness:'Roughness',Normal:'Normal',Cavity:'Cavity',Occlusion:'Occlusion',Mask:'Mask'}
const present=s=>{s.look.shade='studio';s.look.textureOverrides=true}
const editableSlots=look=>isClayV2(look)?textureSlots.filter(id=>!id.startsWith('mapFace')):textureSlots
async function changeMap(ctx,slot,clear=false){
  const file=clear?null:await readFile('.png,.jpg,.jpeg,.webp')
  if(!file&&!clear)return
  return ctx.task('Preparing texture…',async()=>{
    const state=ctx.snapshot()
    if(slot&&!editableSlots(state.look).includes(slot))return
    if(clear){
      for(const key of slot?[slot]:editableSlots(state.look))delete state.attachments[key]
      if(!textureSlots.some(id=>state.attachments[id]))state.look.textureOverrides=false
    }else{
      const raw=new Uint8Array(await file.arrayBuffer())
      const image=await bitmap(raw)
      const dimensions={width:image.width,height:image.height}
      if(ctx.runtime.root.nativeOnly)dimensions.chart='petite-v1'
      image.close()
      state.attachments[slot]=await saveAsset(raw,file.name,dimensions)
      present(state)
    }
    await ctx.replace(state,{id:ctx.saveId,keep:true,fit:false})
    ctx.notify(file?'Applied '+file.name:'Texture overrides removed')
  })
}
function field(ctx,tile,key){
  const slot='map'+tile+key,item=ctx.s.attachments[slot]
  const title=tile.replace('Underwear',' garment')+' '+(label[key]||key)
  const pick=attr(button(item?.name||'Choose image',()=>changeMap(ctx,slot),item?'Image':'Upload','texture-load'),{'aria-label':'Choose '+title.toLowerCase()})
  if(item)pick.title=item.name+' · '+item.width+' × '+item.height
  return div('texture-row',span('',label[key]||key),pick,item&&tool('X','Remove '+title.toLowerCase(),()=>changeMap(ctx,slot,true)))
}
export function texturePanel(ctx){
  const box=div('param-body texture-panel')
  const clay=isClayV2(ctx.s.look)
  if(clay)box.append(div('pad',info('Body maps · override switches are shared with Human. Face maps are preserved.')))
  if(ctx.body.head&&!clay){
    box.append(materialNav(ctx))
    if(ctx.materialPage){box.append(materialPanel(ctx));return box}
    if(!inheritSource(ctx.s.look))box.append(div('pad',info('Material overrides are active. Enable inheritance in Material slots to preview these textures.')))
  }
  if(clay&&!inheritSource(ctx.s.look))return div('pad',info('Body maps are hidden by material overrides. Enable inheritance in Human → Material slots first.'))
  const count=editableSlots(ctx.s.look).filter(slot=>ctx.s.attachments[slot]).length
  const check=(key,title)=>toggle(title,ctx.s.look[key]===true,on=>ctx.edit(s=>{
    if(on&&key==='textureOverrides')present(s)
    s.look[key]=on
  },'commit',{panel:true}))
  const intro=div('pad stack',check('textureOverrides','Enable texture overrides'),
    check('textureDirectX','DirectX normal maps'),
    info((ctx.runtime.root.nativeOnly?'Use the Petite UV tiles.':'Use the original UV tiles.')+' Color maps use sRGB. Normals and grayscale maps use linear data. PNG, JPEG and WebP are supported.'))
  if(count)intro.append(button('Clear '+count+(count===1?' map':' maps'),()=>changeMap(ctx,null,true),'Trash2','link'))
  if(ctx.body.head&&!clay)intro.append(toggle('Show teeth',ctx.textureTeeth===true,on=>{
    ctx.textureTeeth=on
    ctx.refreshDental()
    ctx.focus(on?'mouth':'head')
  }))
  box.append(intro)
  for(const [i,tile] of tiles.entries()){
    if(clay&&tile==='Face')continue
    const id='map'+tile+'Strength'
    const rows=channels.map(k=>field(ctx,tile,k))
    rows.push(component(ctx,{id,label:'Strength',min:0,max:100,unit:'%',default:100,step:1},s=>s.look))
    if(tile==='Face'&&ctx.body.head)rows.push(component(ctx,{id:'mapFaceDetail',label:'Skin detail over maps',min:0,max:100,unit:'%',default:0,step:1},s=>s.look))
    box.append(section(ctx,tile+' · '+(1001+i),rows,true))
  }
  if(ctx.body.head)box.append(
    section(ctx,'Chest · 1001',chestKeys.map(k=>field(ctx,'Chest',k))),
    section(ctx,'Fitting set',[
      info('The body mask controls the new fabric finish inside the fitted panels.'),
      span('line-label','Body · 1002'),...fabricKeys.map(k=>field(ctx,'BodyUnderwear',k)),
      span('line-label','Chest · 1001'),...fabricKeys.slice(0,2).map(k=>field(ctx,'ChestUnderwear',k))
    ])
  )
  if(!clay)box.append(div('pad stack',button('Export material maps',()=>ctx.task('Baking textures…',async()=>{
    const {exportAsset}=await import('./export.js')
    await exportAsset(ctx,'maps')
  }),'Download','secondary fill'),info('The export includes the integrated outfit and uses OpenGL normals. Maps remain editable in the project.')))
  return box
}

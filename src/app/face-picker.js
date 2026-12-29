import {isClayV2} from './clay-guard.js'
import {clayAvailable} from '../portrait/clay.js'
import {v15Available} from '../portrait/v15.js'
import {poseTools} from './clay-poses.js'
import {claySliderValue,pairedEyes,setClayPose} from './clay-expression.js'
import {clayControls} from './clay-controls.js'
import {button,slider,choose,div,info,pressed,titleRow} from './ui.js'

// Presentation only: keep the underlying identity, hair and expressions intact.
export function facePicker(ctx,watch=fn=>ctx.watch(fn),read=()=>ctx.s.look,
  edit=write=>ctx.edit(s=>write(s.look),'commit',{panel:true})){
  const available=clayAvailable(),v15=v15Available()
  const choices=choose('Face rig',[['human','Human'],['anime','Anime'],['clay','Clay'],['v15','Clay v2 · v1.5 head']],null,id=>{
    edit(look=>{
      look.animeFace=id==='anime'
      look.clayFace=id==='clay'||id==='v15'
      if(id==='v15'){
        look.clayV15=true
      }else delete look.clayV15
      if(id==='anime')look.renderStyle='anime'
      if(id!=='human')look.shade='studio'
    })
  },'wrap')
  const female=info(v15?'Preview only. Edit hair in Hair, teeth in Features and poses in Expression. Human exports omit the Clay head.':'Female v1.5 unavailable. Restart the local launcher to load it.')
  const note=info('Clay Head 06 is a Full preview with either fill. Expressions and separate hair are hidden. Head 06 is not supported in model exports. Switch to Human before exporting.')
  const missing=info('Head 06 unavailable. Restart the local launcher to load Clay.')
  missing.hidden=available
  const root=div('stack',titleRow('Face rig'),choices,note,missing,female)
  watch(()=>{
    const look=read(),id=look.clayFace?(look.clayV15?'v15':'clay'):look.animeFace&&look.renderStyle==='anime'?'anime':'human'
    root.hidden=!ctx.body.head
    for(const b of choices.children){
      pressed(b,b.dataset.id===id)
      b.disabled=b.dataset.id==='clay'&&!available||b.dataset.id==='v15'&&!v15
    }
    female.hidden=v15&&id!=='v15'
    note.hidden=id!=='clay'||!available
  })
  return root
}

export function clayExpressionPanel(ctx){
  const panel=div('param-body',div('pad',facePicker(ctx)))
  if(isClayV2(ctx.s.look)&&v15Available()){
    const neutral=button('Neutral',()=>ctx.edit(s=>setClayPose(s,{})),'RotateCcw','secondary')
    panel.append(div('pad stack',titleRow('Clay v2 · Expression',neutral),poseTools(ctx),...[...pairedEyes,...clayControls].map(c=>{
      const read=s=>claySliderValue(s,c.id)
      return slider(ctx,c,()=>read(ctx.s),(v,phase)=>ctx.edit(s=>setClayPose(s,v,c.id),phase),{saved:read})
    })))
  }
  return panel
}

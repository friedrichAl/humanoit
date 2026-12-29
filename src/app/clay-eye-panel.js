import {editOrbit,orbitValues} from './clay-orbit.js'
import {setPupil} from './clay-pupils.js'
import {clayEyeFields,designValues} from './clay-design.js'
import {claySliderValue,pairedEyes,setClayPose} from './clay-expression.js'
import {clayControls} from './clay-controls.js'
import {clayControl} from './clay-panel.js'
import {gazePad,setGaze} from './gaze.js'
import {button,choose,div,info,slider,titleRow,toggle,tool} from './ui.js'

const styles=[
  ['Original','#482414','#482414',0,0,0,0],
  ['Lagoon','#238c97','#238c97',.4,.3,.2,.55],
  ['Honey','#bb7622','#bb7622',-.18,-.25,-.32,.25],
  ['Moonstone','#78a6cf','#ad6125',.22,.14,.08,.7],
  ['Forest','#467544','#467544',.12,-.35,-.55,-.4]
]

export function clayEyePanel(ctx){
  const side=ctx.clayEyeSide??'both'
  const d=()=>({...ctx.s.look.clayDesign,...orbitValues(ctx.s.look,ctx.s.head?.values)})
  const field=id=>clayEyeFields.find(c=>c.id===id)
  const control=(id,target=side,label=field(id).label)=>clayControl(ctx,{...field(id),label},'Eye',target)
  const edit=(fn,phase='commit',panel=false)=>ctx.edit(s=>fn(s.look.clayDesign??=designValues({}),s),phase,{panel})
  const root=div('pad stack',titleRow('Clay v2 · '+ctx.sub,tool('Focus','Frame eyes',()=>ctx.focus('eyes')),tool('ScanFace','Frame face',()=>ctx.focus('head'))))
  if(['Iris','Shape'].includes(ctx.sub))root.append(choose('Edit eye dimensions',[['both','Both'],['L','Left'],['R','Right']],side,id=>{ctx.clayEyeSide=id;ctx.panel(true)}))
  if(ctx.sub==='Iris'){
    root.append(control('irisSize'),control('eyePupil'),toggle('Separate iris colors',d()?.irisSplit,on=>edit((v,state)=>{
      const current=d()
      editOrbit(state,on?{irisSplit:1,'irisColor.L':current.iris,'irisColor.R':current.iris}:
        {irisSplit:0,iris:current['irisColor.'+(side==='R'?'R':'L')]})
    },'commit',true)))
    if(d()?.irisSplit)root.append(control('irisColor','L','Left iris'),control('irisColor','R','Right iris'),info('Linking keeps the selected color, or the left color for Both.'))
    else root.append(control('iris'))
  }else if(ctx.sub==='Shape'){
    for(const key of ['eyeSize','eyeAperture','eyeUpper','eyeLower','eyeTilt','eyeSpacing','eyeHeight','eyeDepth'])root.append(control(key))
  }else if(ctx.sub==='Optics'){
    for(const key of ['sclera','eyeGlint','eyeGlintSize','eyeGloss'])root.append(control(key))
    root.append(info('Painted highlights and gloss affect both eyes.'))
  }else if(ctx.sub==='Motion'){
    const camera=toggle('Look at camera',d()?.gazeCamera,on=>edit(v=>{v.gazeCamera=+on},'commit',true))
    root.append(camera)
    if(!d()?.gazeCamera){
      const pad=gazePad(()=>ctx.s.head.expression,(x,y,p)=>ctx.edit(s=>{
        ctx.gazeGoal=null
        setGaze(s.head,x,y)
      },p))
      ctx.watch(pad.refresh);root.append(pad.root)
    }else root.append(info('Turn off camera tracking to resume manual gaze.'))
    for(const c of [...pairedEyes,...clayControls.filter(c=>/^(Blink|Squint)\./.test(c.id))]){
      const read=s=>claySliderValue(s,c.id)
      root.append(slider(ctx,c,()=>read(ctx.s),(v,p)=>ctx.edit(s=>setClayPose(s,v,c.id),p),{saved:read}))
    }
  }else if(ctx.sub==='Presets'){
    root.append(info('Applies to both eyes. Keeps placement, gaze and expression.'))
    for(const [name,l,r,size,pupil,lid,shine] of styles)root.append(button(name,()=>edit((v,state)=>{
      editOrbit(state,{iris:l,irisSplit:+(l!==r),'irisColor.L':l,'irisColor.R':r,eyeGloss:shine,sclera:field('sclera').default,
        'irisSize.L':size,'irisSize.R':size,'eyeAperture.L':lid,'eyeAperture.R':lid})
      v.eyeGlint=shine;v.eyeGlintSize=shine/2
      for(const s of ['L','R'])setPupil(state,s,pupil)
    }),'','secondary fill'))
  }
  return div('param-body clay-design',root)
}

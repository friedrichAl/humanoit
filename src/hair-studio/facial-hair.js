// Facial pieces are independent of the scalp cut, its guide IDs and wigs.
// A hat or the viewport's scalp visibility switch must not remove them.
const styles={beard:[['stubble','Stubble'],['full','Full beard'],['goatee','Goatee'],['sideburns','Sideburns']],
  moustache:[['pencil','Pencil'],['bushy','Bushy'],['handlebar','Handlebar']]}
export const facialParts=Object.keys(styles)
export const facialShape={width:'Width',thickness:'Thickness',length:'Length',height:'Vertical position',curve:'Curvature'}
export const facialStyles=part=>[['none','None'],...styles[part]]
export function facialSettings(source){
  const result={}
  for(const part of facialParts){
    const input=source?.[part]
    const style=styles[part].some(([id])=>id===input?.style)?input.style:'none'
    const color=typeof input?.color==='string'&&/^#[a-f0-9]{6}$/i.test(input.color)?input.color.toLowerCase():'#43281f'
    const record=result[part]={style,color}
    for(const id of Object.keys(facialShape)){
      const x=input?.[id]
      record[id]=Number.isFinite(x)?Math.max(-100,Math.min(100,x)):0
    }
  }
  return result
}

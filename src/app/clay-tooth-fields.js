const slider=(id,label)=>({id,label,min:-1,max:1,step:.01,default:0})

// Slots run from the viewer's left to right, independently for each arch.
export function toothRows(style){
  switch(style){
    case 'none':return [0,0]
    case 'smooth':return [1,0]
    case 'buck':return [2,0]
    case 'chunky':return [4,4]
    case 'fangs':case 'gap':return [6,0]
    default:return [6,6]
  }
}
export const toothGroups=[
  {label:'Dental identity',controls:[
    {id:'toothStyle',label:'Teeth style',default:'rounded',options:[
      ['smooth','Smooth smile'],['chunky','Chunky clay'],['gap','Front gap'],['buck','Buck teeth'],
      ['crooked','Crooked'],['fangs','Fangs'],['rounded','Rounded (original)'],['none','None']]},
    {...slider('teeth','Teeth visibility'),min:0,default:1}]},
  {label:'Individual teeth',controls:['U','L'].flatMap(row=>Array.from({length:6},(_,i)=>{
    const slot=`tooth${row}${i+1}`
    return [slider(slot+'X','Horizontal position'),slider(slot+'Y','Vertical position'),slider(slot+'Z','Depth')]
  }).flat())}
]

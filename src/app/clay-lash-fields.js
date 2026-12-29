// Only the Clay geometry modifiers live in the design. Shape and material
// belong to head.lashes / look.creatorLashes on both head models.
export const lashGroups=[{label:'Eyelashes',controls:[
  {id:'detailLashes',label:'Lash amount',min:0,max:1,step:.01,default:1},
  {id:'lashDensity',label:'Density',min:-1,max:1,step:.01,default:0},
  {id:'lashCoverage',label:'Lid coverage',min:-1,max:1,step:.01,default:0}
]}]

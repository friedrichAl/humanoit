const sides=[['none','None'],['left','Left'],['right','Right']]
export const detailGroups=[
  {label:'Facial details',controls:[
    {id:'detailMole',label:'Beauty mark',options:sides,default:'none'},
    {id:'detailScar',label:'Cheek scar',options:sides,default:'none'},
    {id:'detailDimples',label:'Dimples',min:0,max:1,step:.01,default:0}
  ]},
  {label:'Accessories',controls:[
    {id:'detailGlasses',label:'Glasses',options:[['none','None'],['round','Round'],['square','Soft square']],default:'none'},
    {id:'detailFrameColor',label:'Frame color',color:true,default:'#352432'},
    {id:'detailEarrings',label:'Earrings',options:[['none','None'],['studs','Studs'],['hoops','Hoops']],default:'none'},
    {id:'detailMetalColor',label:'Earring color',color:true,default:'#efb657'}
  ]}
]

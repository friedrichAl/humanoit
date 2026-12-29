import {facialParts,facialShape,facialStyles} from '../hair-studio/facial-hair.js'

function facialHair(prefix,label){
  return {label,controls:[
    {id:prefix+'Style',label:label+' style',options:facialStyles(prefix),default:'none'},
    {id:prefix+'Color',label:label+' color',color:true,default:'#43281f'},
    ...Object.entries(facialShape)
      .map(([key,title])=>({id:prefix+key[0].toUpperCase()+key.slice(1),label:title,min:-1,max:1,step:.01,default:0}))
  ]}
}
export const beardGroups=facialParts.map(part=>facialHair(part,part[0].toUpperCase()+part.slice(1)))

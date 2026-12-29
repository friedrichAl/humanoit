import {allExpressionPresets} from '../head/catalog.js'

export function readGaze(head){
  const e=head?.expression
  const values=typeof e==='string'?allExpressionPresets[e]?.values:e
  return {lookX:values?.lookX??0,lookY:values?.lookY??0}
}
const rawEye=/^(CTRL_expressions\.)?eyeLook(Up|Down|Left|Right)[LR]$/
export function restoreGaze(head,saved){
  const {lookX,lookY}=readGaze(saved)
  setGaze(head,lookX,lookY)
  for(const [key,value] of Object.entries(saved?.rawExpression??{})){
    if(rawEye.test(key))(head.rawExpression??={})[key]=value
  }
}

// The rig labels horizontal motion from the subject's point of view.
export function setGaze(head,x,y){
  if(typeof head.expression==='string')head.expression={...allExpressionPresets[head.expression]?.values}
  head.expression??={}
  Object.assign(head.expression,{lookX:x,lookY:y})
  for(const key of Object.keys(head.rawExpression||{})){
    if(rawEye.test(key))delete head.rawExpression[key]
  }
}

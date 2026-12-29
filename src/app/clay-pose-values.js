import {clayValues} from './clay-controls.js'

export const expressions={
  Neutral:{},
  Joy:{Smile:.85,JawOpen:.27,'Squint.L':.42,'Squint.R':.42,'BrowLift.L':.24,'BrowLift.R':.24},
  Laugh:{Smile:1,JawOpen:.91,'Squint.L':.88,'Squint.R':.88,'Blink.L':.28,'Blink.R':.28},
  Smirk:{'Corner.L':.96,'Corner.R':-.15,'BrowLift.L':.68,'BrowTilt.L':.36,'Squint.R':.46},
  Surprise:{JawOpen:.86,funnel:.93,widen:1,'BrowLift.L':1,'BrowLift.R':1},
  Fright:{JawOpen:.54,stretch:.86,lowerLip:.38,Frown:.52,widen:.86,'BrowLift.L':.68,'BrowLift.R':.56,'BrowTilt.L':-.98,'BrowTilt.R':-.94},
  Sad:{Frown:.94,'BrowLift.L':.19,'BrowLift.R':.19,'BrowTilt.L':-.91,'BrowTilt.R':-.91,'Squint.L':.28,'Squint.R':.28},
  Angry:{Frown:.68,JawOpen:.23,stretch:.55,upperLip:.47,'BrowLift.L':-.78,'BrowLift.R':-.78,'BrowTilt.L':1,'BrowTilt.R':1,'Squint.L':.84,'Squint.R':.84},
  Worry:{Frown:.64,'BrowLift.L':.45,'BrowLift.R':.32,'BrowTilt.L':-.85,'BrowTilt.R':-.85,JawOpen:.14},
  Scowl:{Frown:.88,'BrowLift.L':-.7,'BrowLift.R':-.7,'BrowTilt.L':.85,'BrowTilt.R':.85,'Squint.L':.65,'Squint.R':.65},
  Wink:{'Blink.R':1,'BrowLift.L':.56,'Corner.R':.95,Smile:.24}
}

export function mixPoses(from,to,amount){
  const a=clayValues(from),b=clayValues(to)
  if(!Number.isFinite(amount)||amount<=0)return a
  if(amount>=1)return b
  for(const id in a)a[id]+=(b[id]-a[id])*amount
  return a
}

// Infer the mix from the actual state so undo, reset and direct edits never
// leave a stale percentage. A pose off this line is a custom expression.
export function poseAmount(from,to,pose){
  const a=clayValues(from),b=clayValues(to),p=clayValues(pose)
  let amount=0,largest=0
  for(const id in a){
    const delta=b[id]-a[id]
    if(Math.abs(delta)>largest){largest=Math.abs(delta);amount=(p[id]-a[id])/delta}
  }
  const expected=mixPoses(a,b,amount)
  return Object.keys(p).every(id=>Math.abs(expected[id]-p[id])<1e-7)?Math.min(1,Math.max(0,amount)):null
}

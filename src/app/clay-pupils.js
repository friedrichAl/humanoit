import {defaultEyes,eyeLimits,eyeSide,pairFor} from '../portrait/creator-eyes.js'

const [min,max]=eyeLimits.Pupil.Dilation
const rest=defaultEyes.EyeLeft.Pupil.Dilation
const eye=side=>eyeSide(side==='L'?'left':'right')
// The approved sculpt is neutral at Creator's default, not the range midpoint.
export function pupilOffsets(look){
  const offsets={}
  for(const side of ['L','R']){
    const key='eyePupil.'+side
    const v=look.creatorEyes?.[eye(side)]?.Pupil.Dilation
    offsets[key]=look.clayDesign?.['nativePupil.'+side]&&Number.isFinite(v)?
      (v-rest)/(v<rest?rest-min:max-rest):look.clayDesign?.[key]??0
  }
  return offsets
}

function writeDilation(s,side,dilation){
  const pair=pairFor(s.look,s.preset),key=eye(side),record=pair[key]
  s.look.creatorEyes={...pair,[key]:{...record,Pupil:{...record.Pupil,Dilation:dilation}}}
}

export function restorePupil(s,base,side){
  const flag='nativePupil.'+side
  if(s.look.clayDesign[flag]||base.look.clayDesign?.[flag]){
    writeDilation(s,side,pairFor(base.look,base.preset)[eye(side)].Pupil.Dilation)
    s.look.clayDesign[flag]=base.look.clayDesign?.[flag]??0
  }
}

export function setPupil(s,side,value){
  writeDilation(s,side,Math.min(max,Math.max(min,rest+value*(value<0?rest-min:max-rest))))
  const design=s.look.clayDesign??={}
  design['nativePupil.'+side]=1
  design['eyePupil.'+side]=0
}

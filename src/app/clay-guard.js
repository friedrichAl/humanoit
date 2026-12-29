// Target the selected design even when its local preview is unavailable.
// A missing asset or a shade change must never unlock the hidden source.
export const isClayV2=look=>Boolean(look?.clayFace&&look.clayV15)

export function clayOnlyBlocked(tab,sub){
  if(tab==='Face')return !['Shape','Features','Expression'].includes(sub)
  if(tab==='Pose')return sub==='Rigging'
  return tab==='Animation'&&sub==='Bake'
}

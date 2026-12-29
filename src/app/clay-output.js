// The source head still exists even when the local Clay preview cannot render.
// Only a viewport image can use the preview; other head outputs target Human.
export function clayOutputIssue(ctx,kind){
  const look=ctx.s?.look
  if(!look?.clayFace||!look.clayV15||kind==='bodyState')return null
  if(kind==='png')return ctx.clayVisible===true?null:
    'Clay v2 is selected but not visible. Restore the Clay preview or switch to Human before capturing a PNG.'
  return 'This operation uses the Human head, not Clay v2. Switch to Human to continue, or save the editable project to keep Clay settings.'
}

export function assertClayOutput(ctx,kind,ErrorType=Error){
  const issue=clayOutputIssue(ctx,kind)
  if(issue)throw new ErrorType(issue)
}

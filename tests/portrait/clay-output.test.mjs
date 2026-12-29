import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {clayOutputIssue} from '../../src/app/clay-output.js'
import {capture} from '../../src/app/photo.js'
import {run as controls} from '../../src/automation/controls.js'
import {run as files} from '../../src/automation/files.js'
import {CommandError} from '../../src/automation/errors.js'

// Use the real export and rig entry points without loading private character tables.
const hooks=registerHooks({load(url,ctx,next){
  if(url.endsWith('/epic/tables.js'))return {format:'module',shortCircuit:true,source:'export default {"rig/mapping.json":[]}'}
  if(url.endsWith('/posing/solver-data.js'))return {format:'module',shortCircuit:true,
    source:'export const drivers=[],twists=[],count=0,rows=[],columns=[],basis=[],packed=[],predictor=[]'}
  return next(url,ctx)
}})
const {exportAsset,measurements,packAssembly}=await import('../../src/app/export.js')
const {buildRig,exportAnimation,exportGame,exportVoice,exportPerformance}=await import('../../src/rig/local.js')
hooks.deregister()

const kinds=['glb','obj','assembly','animation','game','csv','maps','faceMaps','faceCurves','faceState','templates']
const clay=clayVisible=>({s:{look:{clayFace:true,clayV15:true}},clayVisible})

test('Clay v2 never exports Human data even when the preview is hidden',async()=>{
  const blocked=/Clay v2.*Switch to Human/
  for(const visible of [true,false,undefined]){
    const ctx=clay(visible)
    ctx.s.engine='epic'
    for(const kind of kinds)await assert.rejects(exportAsset(ctx,kind),blocked,kind)
    for(const run of [buildRig,exportAnimation,exportGame,exportVoice,exportPerformance,packAssembly])await assert.rejects(run(ctx),blocked,run.name)
    assert.throws(()=>measurements(ctx),blocked)
    assert.equal(clayOutputIssue(ctx,'bodyState'),null)
  }
})

test('Human, legacy Clay and a stale v1.5 flag keep their existing output paths',()=>{
  for(const look of [{},{clayFace:true},{clayV15:true,clayFace:false}])
    for(const kind of [...kinds,'png'])assert.equal(clayOutputIssue({s:{look}},kind),null)
})

test('only visible Clay can capture a PNG; a hidden preview fails before touching the renderer',async()=>{
  assert.equal(clayOutputIssue(clay(true),'png'),null)
  for(const visible of [false,undefined])
    await assert.rejects(capture(clay(visible),{size:2048,transparent:true}),/not visible.*switch to Human/)
})

test('automation reports actionable Clay errors before measurements, rendering, folder or rig checks',async()=>{
  const options={signal:new AbortController().signal,progress(){}}
  const blocked=e=>e instanceof CommandError&&/switch to Human/i.test(e.message)
  for(const visible of [true,false]){
    const ctx=clay(visible)
    assert.throws(()=>controls(ctx,'humanoit_measurements',{},options),blocked)
    if(!visible)assert.throws(()=>controls(ctx,'humanoit_capture',{},options),blocked)
    for(const preset of ['rigged','animation','game'])
      await assert.rejects(files(ctx,'humanoit_export',{preset},options),blocked)
  }
})

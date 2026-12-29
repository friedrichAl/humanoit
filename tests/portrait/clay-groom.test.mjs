import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bindV15} from '../../src/portrait/v15.js'

function fixture(){
  const root=new T.Group()
  function add(name,positions,keys=[]){
    const mesh=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial())
    mesh.name=name
    mesh.geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    mesh.geometry.computeVertexNormals()
    mesh.morphTargetDictionary=Object.fromEntries(keys.map((k,i)=>[k,i]))
    mesh.morphTargetInfluences=keys.map(()=>0)
    root.add(mesh)
    return mesh
  }
  add('Skull',[0,1,0,.1,.596,.33,-.1,.596,.33],['JawOpen'])
  for(const s of [-1,1]){
    const side=s>0?'L':'R',keys=[]
    for(const a of [-1,0,1])for(const b of [-1,0,1])if(a||b)keys.push(`Lift ${a} tilt ${b}`)
    add('Eyebrow.'+side,[s*.038,.745,.3,s*.186,.755,.26,s*.186,.735,.26],keys)
    for(const lid of ['Eyelid.','LowerLid.'])add(lid+side,[0,0,0,.01,0,0,0,.01,0]).position.set(s*.1,.596,.251)
  }
  return {node:name=>root.getObjectByName(name),apply:bindV15(root,true)}
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`)

test('fringe, temples and crown shape local regions and scale with the head',()=>{
  const {node,apply}=fixture(),style={hairStyle:'short'}
  const hair=()=>node('ClayHair').geometry.attributes.position
  apply({},style)
  const rest=hair(),front=38*128,side=front+32
  const groom={...style,hairFringe:1,hairTemples:1,hairCrown:1}
  apply({},groom)
  const shaped=hair()
  assert.ok(shaped.getY(0)>rest.getY(0))
  for(const i of [front,side])assert.ok(shaped.getY(i)<rest.getY(i))
  apply({},{...groom,headWidth:1,headHeight:-1,headDepth:1})
  for(const i of [0,front,side,shaped.count-1]){
    close(hair().getX(i),shaped.getX(i)*1.13)
    close(hair().getY(i),.2+(shaped.getY(i)-.2)*.885)
    close(hair().getZ(i),shaped.getZ(i)*1.12)
  }
  apply({},style);assert.deepEqual(hair().array,rest.array)
  apply.dispose();assert.equal(node('ClayHair'),undefined)
})

test('paired brow tail taper and depth are local, head-relative and reversible',()=>{
  const {node,apply}=fixture(),left=node('Eyebrow.L').geometry.attributes.position,right=node('Eyebrow.R').geometry.attributes.position
  const rest=left.array.slice(),other=right.array.slice()
  apply({},{'browDepth.L':1,'browTaper.L':1})
  assert.deepEqual(right.array,other)
  close(left.getY(0),.745);close(left.getZ(1),.272)
  close(left.getY(1)-left.getY(2),.011)
  apply({},{'browDepth.L':1,'browTaper.L':1,headDepth:1,headWidth:-1})
  close(left.getZ(1),.272*1.12);close(left.getX(1),.186*.87)
  apply({},{});assert.deepEqual(left.array,rest);apply.dispose()
})

test('lash roots follow their own lid contours, pivot edits, squint and full blink',()=>{
  const {node,apply}=fixture(),upper=node('Eyelid.L'),lower=node('LowerLid.L')
  const fan=lid=>lid.getObjectByName(lid===upper?'Upper lashes':'Lower lashes')
  const design={detailLashes:1,'eyeUpper.L':1,'eyeLower.L':1,'eyeSize.L':1,'eyeTilt.L':1,'eyeHeight.L':1,'eyeAperture.L':-1,headWidth:.8,headHeight:-.7}
  apply({},design)
  const count=fan(upper).getObjectByName('Lash').geometry.attributes.position.count
  const styled={...design,lashDensity:1,lashCoverage:1}
  for(const pose of [{},{'Squint.L':.85},{'Blink.L':1}]){
    apply(pose,styled)
    for(const lid of [upper,lower]){
      const row=fan(lid),p=row.getObjectByName('Lash').geometry.attributes.position
      if(lid===upper)assert.ok(p.count>count)
      const root=new T.Vector3()
      for(let k=0;k<8;k++)root.add(new T.Vector3().fromBufferAttribute(p,k))
      root.multiplyScalar(1/8)
      const t=lid===upper?-.67:-.60
      const expected=new T.Vector3(.0864*Math.sin(t),(lid===upper?1:-1)*.0864*Math.cos(t),0)
      close(row.localToWorld(root).distanceTo(lid.localToWorld(expected)),0)
    }
    assert.equal(fan(upper).parent,upper)
    assert.equal(fan(lower).parent,lower)
    close(node('Eyelid.R').scale.x,1)
  }
  apply.dispose()
})


test('native lashes switch style, pigment, visibility and restore retracted lids',()=>{
  const {node,apply}=fixture(),design={detailLashes:1}
  const render=(style,settings)=>apply({},design,{style,settings})
  render('ShortSparse')
  const count=node('Lash').geometry.attributes.position.count
  render('LongCurl',{DyeColor:[0,0,0,1],Redness:0,Roughness:.7})
  assert.ok(node('Lash').geometry.attributes.position.count>count)
  assert.equal(node('Lash').material.color.getHex(),0)
  close(node('Lash').material.roughness,.7)
  render('LongCurl',{bEnableGrooms:false})
  assert.equal(node('Lash'),undefined)
  render('default',{bEnableGrooms:false});assert.ok(node('Lash'))
  render('none');assert.equal(node('Lash'),undefined)
  close(node('Eyelid.L').scale.x,.79)
  apply.dispose()
})

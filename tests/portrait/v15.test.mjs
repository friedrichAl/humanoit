import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bindV15} from '../../src/portrait/v15.js'
import {copyV15,clayValues,clayDentalLook} from '../../src/app/clay-controls.js'

function fixture(editable=false,mouth=false,cheeks=false){
  const root=new T.Group(),nodes={}
  function add(name,keys=[]){
    const mesh=nodes[name]=new T.Mesh()
    if(editable){
      if(name.includes('Lid.')||name.startsWith('Eyelid.'))mesh.position.set(name.endsWith('L')?.1:-.1,.596,.251)
      mesh.material=new T.MeshStandardMaterial()
      mesh.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(cheeks?[.198,.428,.29,-.198,.428,.29,0,.45,.33]:[
        .1,mouth?.302:.596,.33, -.1,mouth?.302:.596,.33, .13,mouth ? 0.346 : 0.30,.31
      ]),3))
      mesh.geometry.computeVertexNormals()
    }
    mesh.userData.name=name
    mesh.morphTargetDictionary=Object.fromEntries(keys.map((k,i)=>[k,i]))
    mesh.morphTargetInfluences=keys.map(()=>0)
    root.add(mesh)
  }
  add('Skull',['JawOpen'])
  for(const side of ['L','R']){
    add('Eyelid.'+side);add('LowerLid.'+side)
    const keys=[]
    for(const i of [-1,0,1])for(const j of [-1,0,1])if(i||j)keys.push(`Lift ${i} tilt ${j}`)
    add('Eyebrow.'+side,keys)
  }
  const original=root.clone()
  return {nodes,original,apply:bindV15(root,editable)}
}

test('independent lid pivot, scale, jaw and neutral reset',()=>{
  const {nodes,apply}=fixture()
  for(const side of ['L','R']){
    apply({['Blink.'+side]:1,JawOpen:.75})
    assert.equal(nodes['Eyelid.'+side].scale.x,1)
    assert.equal(nodes['Eyelid.'+side].rotation.x,Math.acos(1-1.24))
    assert.equal(nodes['LowerLid.'+side].rotation.x,-Math.acos(1-.76))
    assert.equal(nodes['Eyelid.'+(side==='L'?'R':'L')].rotation.x,0)
    assert.equal(nodes.Skull.morphTargetInfluences[0],.75)
    apply({});assert.equal(nodes['Eyelid.'+side].scale.x,.79)
    assert.equal(nodes.Skull.morphTargetInfluences[0],0)
  }
})
test('signed mouth corners deform only their side and return to the original sculpt',()=>{
  const {nodes,original,apply}=fixture(true,true)
  const pos=nodes.Skull.geometry.attributes.position.array,rest=pos.slice()
  apply({'Corner.L':1})
  assert.ok(pos[1]>rest[1]);assert.equal(pos[4],rest[4])
  apply({'Corner.R':-1})
  assert.equal(pos[1],rest[1]);assert.ok(pos[4]<rest[4])
  assert.deepEqual(original.children[0].geometry.attributes.position.array,rest)
  apply({});assert.deepEqual(pos,rest)
  apply.dispose()
})
test('signed brow corners, mixed weights and neutral contribution',()=>{
  const {nodes,apply}=fixture()
  apply({'BrowLift.L':.5,'BrowTilt.L':-.25,'BrowLift.R':-1,'BrowTilt.R':1})
  assert.deepEqual(nodes['Eyebrow.L'].morphTargetInfluences,[0,0,0,.125,0,.125,.375,0])
  assert.deepEqual(nodes['Eyebrow.R'].morphTargetInfluences,[0,0,1,0,0,0,0,0])
  apply();assert.ok(nodes['Eyebrow.L'].morphTargetInfluences.every(x=>x===0))
})
test('invalid data is bounded and legacy recipes clear the v1.5 rig',()=>{
  const look={}
  copyV15(look,{clayFace:true,clayV15:true,clayControls:{JawOpen:5,'Blink.L':NaN,'BrowTilt.R':-2}})
  assert.deepEqual(look.clayControls,{...clayValues(),JawOpen:1,'BrowTilt.R':-1})
  copyV15(look,{clayFace:true});assert.deepEqual(look,{})
})

test('design moves eye and pivot together without mutating template or accumulating pose',()=>{
  const {nodes,original,apply}=fixture(true),skull=nodes.Skull,source=original.children[0]
  assert.notEqual(skull.material,source.material);assert.notEqual(skull.geometry,source.geometry)
  const rest=source.geometry.attributes.position.array.slice(),pos=skull.geometry.attributes.position.array
  const design={'eyeSpacing.L':1,skin:'#663355',texture:.5}
  apply({Smile:1,JawOpen:.4,'Squint.R':1},design)
  assert.ok(Math.abs(pos[0]-rest[0]-.024)<1e-6)
  assert.equal(pos[3],rest[3]);assert.ok(pos[7]>rest[7]);assert.equal(skull.morphTargetInfluences[0],.4)
  assert.equal(nodes['Eyelid.L'].parent.position.x,.1+.024)
  assert.ok(nodes['LowerLid.R'].rotation.x<0)
  assert.equal(skull.material.normalScale.x,.5);assert.equal(source.material.normalScale.x,1)
  const changed=pos.slice();apply({},design);assert.equal(pos[7],rest[7])
  apply({Smile:1},design);assert.deepEqual(pos,changed)
  assert.deepEqual(source.geometry.attributes.position.array,rest)
  apply();assert.deepEqual(pos,rest);assert.equal(skull.material.normalScale.x,1)
  assert.deepEqual(skull.geometry.attributes.normal.array,source.geometry.attributes.normal.array)
  apply.dispose()
})

test('clay teeth follow the editable mouth, separate with jaw and hide at rest',()=>{
  const {nodes,apply}=fixture(true)
  apply({})
  const teeth=nodes.Skull.parent.children.find(o=>o.name==='Clay teeth')
  assert.equal(teeth.visible,false)
  apply({JawOpen:.5});assert.equal(teeth.visible,true)
  const p=teeth.geometry.attributes.position
  const height=()=>Math.max(...p.array.filter((_,i)=>i%3===1))-Math.min(...p.array.filter((_,i)=>i%3===1))
  const half=height(),x=p.getX(0)
  apply({JawOpen:1},{mouthX:1});assert.ok(height()>half);assert.ok(p.getX(0)>x)
  apply({JawOpen:1},{teeth:0});assert.equal(teeth.visible,false)
  apply({JawOpen:1});assert.equal(teeth.visible,true)
  apply({});assert.equal(teeth.visible,false)
  apply.dispose();assert.equal(teeth.parent,null)
})

test('tooth styles switch at fixed pose and restore the legacy smile',()=>{
  const {nodes,apply}=fixture(true),pose={JawOpen:.9,Smile:.8}
  apply(pose)
  const teeth=nodes.Skull.parent.children.find(o=>o.name==='Clay teeth')
  const shape=()=>teeth.geometry.attributes.position.array.slice()
  const profiles=[shape()]
  for(const toothStyle of ['smooth','chunky','gap','buck','crooked','fangs']){
    apply(pose,{toothStyle})
    const points=shape()
    assert.ok(teeth.visible&&points.length&&points.every(Number.isFinite))
    for(const prior of profiles)assert.notDeepEqual(points,prior)
    profiles.push(points)
  }
  apply(pose,{toothStyle:'none'});assert.equal(teeth.visible,false)
  apply(pose,{toothStyle:'unknown'});assert.equal(teeth.visible,true)
  assert.deepEqual(shape(),profiles[0])
  apply.dispose()
})

test('dental previews preserve saved expression and never override Human',()=>{
  const look={clayFace:true,clayV15:true,clayControls:{JawOpen:.2,Frown:1}}
  assert.equal(clayDentalLook(look,'inspect',0).clayControls.JawOpen,0)
  assert.equal(clayDentalLook(look,'laugh').clayControls.Smile,1)
  assert.equal(clayDentalLook(look,'smile').clayControls.Frown,0)
  assert.equal(clayDentalLook(look,''),look)
  assert.deepEqual(look.clayControls,{JawOpen:.2,Frown:1})
  assert.deepEqual(clayDentalLook({},'laugh'),{})
})

test('individual tooth offsets stay local, gums retract and smile styling is pose dependent',()=>{
  const {nodes,apply}=fixture(true),pose={JawOpen:1},root=nodes.Skull.parent
  apply(pose)
  const teeth=root.children.find(o=>o.name==='Clay teeth'),gums=root.children.find(o=>o.name==='Clay gums')
  const points=teeth.geometry.attributes.position.array,rest=points.slice()
  const face=nodes.Skull.geometry.attributes.position.array,neutral=face.slice()
  const design={toothU1X:1},dental={smileStyle:{gumExposure:0,curve:1}}
  apply(pose,design,undefined,dental)
  assert.notEqual(points[0],rest[0]);assert.deepEqual(points.slice(points.length/12),rest.slice(rest.length/12))
  assert.deepEqual(face,neutral)
  apply({...pose,Smile:1},{},undefined,{smileStyle:{gumExposure:1}});assert.ok(gums.visible)
  const smile=face.slice();apply({...pose,Smile:1},design,undefined,dental)
  assert.notDeepEqual(face,smile);assert.equal(gums.visible,false)
  apply(pose);assert.deepEqual(points,rest);apply.dispose();assert.equal(gums.parent,null)
})

test('lash rows follow blinks, can be hidden independently and detach on disposal',()=>{
  const {nodes,apply}=fixture(true),lid=nodes['Eyelid.L']
  const design={detailLashes:1},style='LongThickCurl'
  apply({},design,{style})
  const upper=lid.getObjectByName('Upper lashes'),angle=lid.rotation.x
  assert.equal(upper.parent,lid)
  apply({'Blink.L':1},design,{style});assert.ok(lid.rotation.x>angle)
  assert.equal(upper.parent,lid)
  apply({},design,{style,settings:{UpperLength:0}});assert.equal(upper.parent,null)
  assert.ok(!lid.getObjectByName('Upper lashes'))
  const lower=nodes['LowerLid.L'].getObjectByName('Lower lashes')
  assert.ok(lower);apply.dispose();assert.equal(lower.parent,null)
})

test('makeup updates the compiled shader and moving lids without staining brows or neutral saves',()=>{
  const {nodes,apply}=fixture(true,true)
  const shader={uniforms:{},vertexShader:'void main() {',fragmentShader:'void main() {'}
  nodes.Skull.material.onBeforeCompile(shader)
  const u=shader.uniforms,lid=nodes['Eyelid.L'].material.color,brow=nodes['Eyebrow.L'].material.color
  apply({},{})
  const rest=lid.clone(),hair=brow.clone()
  apply({'Blink.L':1},{lipTint:'#cd205a',lipStrength:2,cheekStrength:.6,lidTint:'#776688',lidStrength:1})
  assert.equal(u.clayLip.value.getHexString(),'cd205a')
  assert.equal(u.lipStrength.value,1);assert.equal(u.cheekStrength.value,.6)
  assert.equal(lid.getHexString(),'776688');assert.deepEqual(brow,hair)
  apply({},{})
  for(const layer of ['lip','cheek','lid'])assert.equal(u[layer+'Strength'].value,0)
  assert.deepEqual(lid,rest);apply.dispose()
})

test('native smile edits invalidate Clay face geometry only while smiling',()=>{
  const {nodes,apply}=fixture(true,true),pose={Smile:.85,JawOpen:.6}
  const face=nodes.Skull.geometry.attributes.position.array,rest=face.slice()
  apply(pose)
  const baseline=face.slice(),smileStyle={}
  for(const id of ['width','curve','asymmetry','thinning','cheeks']){
    smileStyle[id]=.75
    apply(pose,{},undefined,{smileStyle})
    assert.notDeepEqual(face,baseline,id)
    apply({}, {},undefined,{smileStyle})
    assert.deepEqual(face,rest)
    delete smileStyle[id]
    apply(pose,{},undefined,{smileStyle});assert.deepEqual(face,baseline)
  }
  apply.dispose()
})

test('downward gaze lowers upper lids but never alters the closed seam',()=>{
  const {nodes,apply}=fixture(true)
  const upper=nodes['Eyelid.L'],lower=nodes['LowerLid.L']
  const pose=(lookY,blink)=>apply({'Blink.L':blink},{},{style:'default'},{gaze:{lookY}})
  pose(0,0);const rest=upper.rotation.x
  pose(-1,0);assert.ok(upper.rotation.x>rest)
  pose(-1,1);const seam=[upper.rotation.x,lower.rotation.x]
  pose(1,1);assert.deepEqual([upper.rotation.x,lower.rotation.x],seam)
  pose(0,0);assert.equal(upper.rotation.x,rest)
  apply.dispose()
})

test('smirks lift one cheek and brow, cheek raise lifts both and widening preserves closure',()=>{
  const {nodes,apply}=fixture(true,false,true)
  const p=nodes.Skull.geometry.attributes.position.array,rest=p.slice()
  const upper=nodes['Eyelid.L'],lower=nodes['LowerLid.L']
  apply({});const height=upper.parent.scale.y
  apply({'Corner.L':1})
  assert.ok(p[1]>rest[1]&&p[2]>rest[2]);assert.deepEqual(p.slice(3,6),rest.slice(3,6))
  assert.ok(nodes['Eyebrow.L'].morphTargetInfluences.some(Boolean))
  assert.ok(!nodes['Eyebrow.R'].morphTargetInfluences.some(Boolean))
  apply({'Blink.L':1});const seam=[upper.rotation.x,lower.rotation.x]
  apply({'Blink.L':1,widen:1,cheekRaise:1})
  assert.ok(upper.parent.scale.y>height);assert.ok(p[1]>rest[1]&&p[4]>rest[4])
  assert.deepEqual([upper.rotation.x,lower.rotation.x],seam)
  apply({});assert.deepEqual(p,rest);assert.equal(upper.parent.scale.y,height)
  apply.dispose()
})

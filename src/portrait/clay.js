import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {bodyOpening} from './anime-neck.js'

// One shared, immutable mesh and set of maps per editor session.
let pending,template
export function clayAvailable(){return !!template}
export function loadClay(){
  if(globalThis.location?.hostname!=='127.0.0.1')return Promise.resolve(null)
  return pending??=readHead().catch(error=>{console.warn('Head 06 unavailable:',error);return null})
}
async function readHead(){
  const response=await fetch('/__private/head06.glb',{signal:AbortSignal.timeout(10000)})
  if(!response.ok||response.headers.get('content-type')!=='model/gltf-binary')throw Error('Check local launcher and source GLB')
  const {scene}=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'')
  let source
  scene.traverse(o=>{if(o.isMesh)source=o})
  const g=source.geometry,p=g.attributes.position,ids=[],index=[],remap=new Map()
  for(let i=0;i<p.count;i++)if(p.getX(i)>.19&&p.getY(i)<.36){remap.set(i,ids.length);ids.push(i)}
  if(ids.length!==1114||!source.material.map)throw Error('Unexpected clay set')
  for(let i=0;i<g.index.count;i+=3){
    const face=[0,1,2].map(k=>remap.get(g.index.getX(i+k)))
    if(face.every(v=>v===undefined))continue
    if(face.includes(undefined))throw Error('Clay selection intersects a triangle')
    index.push(...face)
  }
  const geo=new T.BufferGeometry()
  for(const [name,a] of Object.entries(g.attributes)){
    const data=new Float32Array(ids.length*a.itemSize)
    ids.forEach((id,i)=>data.set(a.array.subarray(id*a.itemSize,(id+1)*a.itemSize),i*a.itemSize))
    geo.setAttribute(name,new T.BufferAttribute(data,a.itemSize))
  }
  geo.setIndex(index);geo.computeBoundingBox()
  const center=geo.boundingBox.getCenter(new T.Vector3())
  geo.translate(-center.x-.0035,-geo.boundingBox.min.y-.068,-center.z+.015)
  g.dispose()
  template=new T.Mesh(geo,source.material)
  template.name='Clay · Head 06';template.castShadow=template.receiveShadow=true
  return template
}

export function clayAttachment(body,model=template){
  const id=body.jointNames.indexOf('head'),group=new T.Group(),head=model.clone()
  if(id<0)throw Error('Missing head joint')
  const {triangles,removed,ring}=bodyOpening(body),n=ring.length
  const geo=new T.BufferGeometry(),verts=new T.BufferAttribute(new Float32Array(n*6),3),indices=[]
  const material=new T.MeshStandardMaterial({roughness:.8,side:T.DoubleSide})
  const collar=new T.Mesh(geo,material),target=new T.Vector3(),inv=new T.Quaternion()
  group.add(head,collar);group.name='Head 06 attachment'
  // Follow the actual body opening below, overlap the sculpt's baked neck above.
  const rim=ring.map((v,i)=>{
    const j=(i+1)%n
    indices.push(i,j,n+i,j,n+j,n+i)
    const angle=Math.atan2(body.anchor[3*v],body.anchor[3*v+2])
    return new T.Vector3(.032*Math.sin(angle),-.034,.026*Math.cos(angle))
  })
  geo.setAttribute('position',verts);geo.setIndex(indices)
  let rest
  function update(m,look){
    if(rest!==m.restPositions){
      rest=m.restPositions
      let crown=-Infinity
      for(let i=1;i<rest.length;i+=3)crown=Math.max(crown,rest[i])
      head.scale.setScalar((crown-m.restJoints[id*3+1])/.262)
    }
    head.position.fromArray(m.joints,id*3)
    inv.fromArray(m.restRotations,id*4).normalize().invert()
    head.quaternion.fromArray(m.rotations,id*4).normalize().multiply(inv)
    head.updateMatrix();material.color.set(look.skin)
    surface(m)
  }
  function surface(m){
    ring.forEach((v,i)=>{
      verts.array.set(m.positions.subarray(3*v,3*v+3),3*i)
      target.copy(rim[i]).applyMatrix4(head.matrix).toArray(verts.array,3*(n+i))
    })
    verts.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
  }
  return {group,triangles,removed,update,surface,dispose(){geo.dispose();material.dispose()}}
}

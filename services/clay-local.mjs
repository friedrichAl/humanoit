import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

// Opt-in, loopback only. Never copy the artist's model to public or dist.
export function clayLocal(path){
  function mount(server){
    const v15=process.env.HUMANOIT_V15_GLB
    for(const [file,source,hash] of [
      ['head06.glb',path,'585cb6532be337bb562f7708b1b65d5c438dba3b1b3dd17a9e31b4e43b97b221'],
      ['v15.glb',v15,'82d149841151926c0deabb86cd26191a2190108e1e3ac23547ec10340aeee29e']
    ])if(source)server.middlewares.use('/__private/'+file,async(req,res)=>{
      const host=req.headers.host
      if(!/^127\.0\.0\.1:\d+$/.test(host)||req.headers['sec-fetch-site']!=='same-origin'||req.method!=='GET')return res.writeHead(403).end()
      try{
        const data=await readFile(source)
        if(createHash('sha256').update(data).digest('hex')!==hash)return res.writeHead(422).end()
        res.writeHead(200,{'Content-Type':'model/gltf-binary','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'}).end(data)
      }catch{res.writeHead(404).end()}
    })
  }
  return {name:'local-head06',configureServer:mount,configurePreviewServer:mount}
}

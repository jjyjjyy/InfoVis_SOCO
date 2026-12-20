const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const root=path.resolve(__dirname,'..')
const read=p=>fs.readFileSync(path.join(root,p),'utf8').replaceAll('\r\n','\n')
function write(file,data){
  const name=path.join(root,file)
  fs.mkdirSync(path.dirname(name),{recursive:true})
  fs.writeFileSync(name,data)
}
const catalog=[],offline={},views=[]
const schemas=require('../packages/data/result-schema').registry()
const previous=fs.existsSync(path.join(root,'registry/catalog.json'))?JSON.parse(read('registry/catalog.json')).modules:[]
const digest=code=>crypto.createHash('sha256').update(code).digest('hex')
const asciiJSON=value=>JSON.stringify(value).replace(/[^\x00-\x7f]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
const version=v=>v.split('.').map(Number)
function newer(a,b){
  const left=version(a),right=version(b)
  const i=left.findIndex((v,i)=>v!==right[i])
  return i>=0&&left[i]>right[i]
}
const tasks=['clusters','details','relationships','analysis']
const folders=fs.readdirSync(path.join(root,'modules')).sort()
for(const folder of [...tasks,...folders.filter(k=>!tasks.includes(k))]){
  const dir='modules/'+folder+'/'
  const meta=JSON.parse(read(dir+'module.json'))
  const pkg=JSON.parse(read(dir+'package.json'))
  if(!/^soco\.[a-z][a-z0-9-]*$/.test(meta.id)||meta.id!=='soco.'+folder||pkg.version!==meta.version||
    !/^\d+\.\d+\.\d+$/.test(meta.version)||meta.sdk!=='^1.0.0'||meta.entry!=='index.js')throw Error('Invalid manifest '+dir)
  let code=read(dir+meta.entry)
  if(meta.type==='view'||meta.type==='media'){
    views.push(`{...${JSON.stringify(meta)},...${code}}`)
    continue
  }
  const resources = meta.sources || ['analysis.js','chart.js','index.js'].filter(f=>fs.existsSync(path.join(root,dir+f)))
  if (!resources.every(f => /^[a-z-]+\.js$/.test(f)) || !resources.includes(meta.entry)) {
    throw Error('Invalid module source list: '+dir)
  }
  const shared = (meta.shared || []).map(name => {
    if (!['predict','exchange'].includes(name)) throw Error('Unknown shared function: '+name)
    return read('packages/data/'+name+'.js')
  })
  code = [...shared, ...resources.map(f => read(dir+f))].join('\n')
  if(!code.includes('export default'))throw Error('Missing module export')
  if(meta.type==='tool'){
    if(!['clusters','details','relationships'].includes(meta.owner))throw Error('Unknown task '+dir)
    const factory=code.replace(/^export default /m,'return ')
    if(factory===code)throw Error('Missing built-in renderer '+dir)
    views.push('{...'+JSON.stringify(meta)+',...(()=>{\n'+factory+'\n})()}')
    continue
  }
  if(!['dashboard','panel'].includes(meta.type)||!meta.question?.trim())throw Error('An analysis needs a research question '+dir)
  schemas.register(meta)
  const sha256=digest(code)
  const url=`registry/packages/${folder}/${meta.version}/index.js`
  const disk=path.join(root,url)
  if(fs.existsSync(disk)&&read(url)!==code&&!process.argv.includes('--development'))throw Error('Bump version before replacing '+url)
  const before=previous.find(o=>o.id===meta.id)
  const history=before?.history?.slice()||[]
  if(before&&before.version!==meta.version){
    if(!newer(meta.version,before.version))throw Error('Version must increase for '+folder)
    const {history:old,...release}=before
    const archived='archive/'+release.url
    if(fs.existsSync(path.join(root,archived))){
      if(digest(read(archived))!==release.sha256)throw Error('Modified archived package '+archived)
    }else history.unshift(release)
  }
  for(const h of history){
    if(h.url!=='registry/packages/'+folder+'/'+h.version+'/index.js'||!/^\d+\.\d+\.\d+$/.test(h.version))throw Error('Invalid release')
    const pinned=read(h.url)
    if(digest(pinned)!==h.sha256)throw Error('Modified pinned package '+h.url)
    offline[h.sha256]=pinned
  }
  catalog.push({...meta,sha256,url,bytes:Buffer.byteLength(code),history})
  offline[sha256]=code
  write(url,code)
}
write('registry/catalog.json',JSON.stringify({schema:1,modules:catalog},null,2)+'\n')
write('registry/offline.js',`SocoOffline(${asciiJSON(offline)})\n`)
write('registry/builtins.js',`const SocoBuiltins=[${views.join(',\n')}]\nconst SocoCatalog=${JSON.stringify(catalog)}\n`)
const html=read('index.html')
const template=read('packages/core/library.html').trim()
const next=html.replace(/<section id="library"[\s\S]*?<\/section>/,()=>template)
if(next!==html)write('index.html',next)
if(!process.argv.includes('--registry')){
  const search=[root,path.join(root,'outputs/module-deps')]
  const esbuild=require(require.resolve('esbuild',{paths:search}))
  const dist=path.dirname(require.resolve('@duckdb/duckdb-wasm',{paths:search}))
  const out=path.join(root,'data/engine')
  fs.mkdirSync(out,{recursive:true})
  esbuild.buildSync({entryPoints:[path.join(root,'packages/data/sql-entry.mjs')],outfile:path.join(out,'sql.js'),
    bundle:true,format:'iife',target:'es2021',platform:'browser',minify:true,nodePaths:search.map(d=>path.join(d,'node_modules'))})
  const deps=path.dirname(path.dirname(path.dirname(dist)))
  const notices=['apache-arrow/LICENSE.txt','apache-arrow/NOTICE.txt','flatbuffers/LICENSE','@swc/helpers/LICENSE','tslib/LICENSE.txt','tslib/CopyrightNotice.txt','json-bignum/LICENSE']
  const legal=['DuckDB-Wasm\n'+read('packages/data/duckdb-wasm.LICENSE'),...notices.map(f=>f+'\n'+fs.readFileSync(path.join(deps,f),'utf8'))]
  fs.writeFileSync(path.join(out,'NOTICES.txt'),legal.join('\n\n'))
  for(const f of ['duckdb-browser-eh.worker.js','duckdb-eh.wasm'])fs.copyFileSync(path.join(dist,f),path.join(out,f))

}
console.log('behaviall',views.length,'built-in modules,',catalog.length,'installable')

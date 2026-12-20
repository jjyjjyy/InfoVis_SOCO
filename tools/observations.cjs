const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const store=require('../packages/data/store.js')
const base=path.resolve(__dirname,'..')
function readStore(profile){
  const root=base
  const read=file=>fs.readFileSync(path.join(root,file),'utf8')
  let files
  if(profile==='demo')files=['src/tracks.js','src/demo.js']
  else if(profile==='oft')files=['data/oft/index.js','src/dataset.js','src/tracks.js','src/demo.js']
  else if(profile==='clips')files=['data/clips/index.js','src/dataset.js','src/clips.js']
  else throw Error('Unknown data profile: '+profile)
  const code=files.map(file=>file==='data/oft/index.js'?read(file).replace('window.OFT=','window.SocoDataset='):read(file))
  const {Demo,Tracks}=vm.runInNewContext(code.join(';\n')+';({Demo,Tracks})',{atob,window:{}})
  return store.create(Demo,Tracks,Demo.id||profile)
}
if(require.main===module){
  const db=readStore(process.argv[2])
  const {metadata:m}=db
  let lines=JSON.stringify(m)+'\n'
  for(const layer of Object.keys(m.sets))for(const index of m.sets[layer].keys()){
    for(const w of db.windows){
      const a=db.observation(w.id,layer,index)
      lines+=JSON.stringify([a.id,a.entity_id,a.observation_id,a.start_us,a.end_us,Object.values(a.features),Object.values(a.states)])+'\n'
      if(lines.length>4e5){process.stdout.write(lines);lines=''}
    }
  }
  process.stdout.write(lines)
}
module.exports=readStore

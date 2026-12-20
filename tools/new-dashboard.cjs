const fs=require('node:fs')
const path=require('node:path')
const schemas=require('../packages/data/result-schema')

function createDashboard(root,name){
  if(typeof name!=='string'||!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)||name.length>49)
    throw Error('Use a short lowercase dashboard name, such as cue-response.')
  const type=name.replaceAll('-','_')
  const title=name[0].toUpperCase()+name.slice(1).replaceAll('-',' ')
  const source=path.join(root,'templates','dashboard')
  const dir=path.join(root,'modules',name)
  const sample=path.join(root,'outputs','dashboard-examples',name)
  if(fs.existsSync(dir)||fs.existsSync(sample))throw Error('Dashboard or example already exists: '+name)
  const read=file=>fs.readFileSync(path.join(source,file),'utf8')
    .replaceAll('event-response',name).replaceAll('event_response',type).replaceAll('Event response',title)
  const files=['module.json','package.json','index.js'].map(file=>[file,read(file)])
  const spec=JSON.parse(files[0][1])
  const catalog=fs.readdirSync(path.join(root,'modules')).map(folder=>
    JSON.parse(fs.readFileSync(path.join(root,'modules',folder,'module.json'),'utf8')))
  schemas.registry(catalog).register(spec)
  const result=read('example.json')
  const manifest={format:'behaviall',version:1,name:title+' demo',files:[
    {type:'behavior',path:'behavior/windows.csv'},{type:'analysis',path:'analyses/cues.json'}]}
  const windows=['recording_id,entity_id,layer,start_s,end_s,run_id,state_id',
    ...['rest','rest','move','move','move','move','move','rest'].map((v,i)=>['r1','subject','individual',i,i+1,'tracking',v].join(','))]
  fs.mkdirSync(dir)
  for(const [file,content] of files)fs.writeFileSync(path.join(dir,file),content,{flag:'wx'})
  for(const sub of ['behavior','analyses'])fs.mkdirSync(path.join(sample,sub),{recursive:true})
  fs.writeFileSync(path.join(sample,'project.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'})
  fs.writeFileSync(path.join(sample,'behavior','windows.csv'),windows.join('\n')+'\n',{flag:'wx'})
  fs.writeFileSync(path.join(sample,'analyses','cues.json'),result,{flag:'wx'})
  return {dir,sample}
}
if(require.main===module){
  const {dir,sample}=createDashboard(path.resolve(__dirname,'..'),process.argv[2])
  console.log('Created '+dir+'\nRun node tools/build.cjs --registry, reload the page and open '+sample)
}
module.exports=createDashboard

const DatasetFolder=(()=>{
  const D=typeof module==='undefined'?BehaviorData:require('./observations')
  const formats={video:/\.(?:webm|mp4|m4v|mov|ogv)$/i,pose:/\.csv$/i}
  const folders={video:['videos','video'],pose:['pose','poses','skeleton','skeletons']}
  const leaf=path=>path.split('/').at(-1)
  function relative(value){
    const path=value.replaceAll('\\','/')
    if(path.includes(':')||path.split('/').some(s=>!s||s==='.'||s==='..'))throw Error('Use a path inside the selected folder: '+value)
    return path
  }
  function collect(files){
    const entries=new Map()
    let root
    for(const file of files){
      const nameInFolder=file.webkitRelativePath||file.name
      if(nameInFolder.endsWith('/.'))continue
      const full=relative(nameInFolder)
      const split=full.indexOf('/')
      const name=split<0?'':full.slice(0,split)
      if(root!==undefined&&root!==name)throw Error('Choose one dataset folder.')
      root=name
      const path=full.slice(split+1)
      if(entries.has(path))throw Error('Duplicate file path: '+path)
      entries.set(path,file)
    }
    const observations=entries.get('observations.csv')
    return {title:root||'Dataset',observations,manifest:entries.get('media.csv'),entries}
  }
  function index(files){
    const folder=collect(files)
    if(!folder.observations)throw Error('Choose the folder that contains observations.csv.')
    return folder
  }
  function paths(text,ids){
    const map=new Map()
    if(text==null)return map
    for(const r of D.table(text,['recording_id'])){
      const id=r.recording_id
      if(!ids.has(id))throw Error('Unknown recording in media.csv: '+id)
      if(map.has(id))throw Error('Duplicate recording in media.csv: '+id)
      if(!('video' in r||'pose' in r))throw Error('Include a video or pose column in media.csv.')
      map.set(id,r)
    }
    return map
  }
  function match(folder,recordings,text){
    const ids=new Set(recordings.map(r=>r.recording_id))
    const mapped=paths(text,ids)
    const counts=new Map()
    for(const id of ids)counts.set(leaf(id),1+(counts.get(leaf(id))||0))
    const auto={video:new Map(),pose:new Map()}
    for(const path of folder.entries.keys()){
      const dir=path.split('/')[0],file=path.slice(dir.length+1)
      for(const kind of ['video','pose']){
        if(!folders[kind].includes(dir)||!formats[kind].test(file))continue
        const key=file.replace(formats[kind],'')
        if(!auto[kind].has(key))auto[kind].set(key,[])
        auto[kind].get(key).push(path)
      }
    }
    const links=new Map()
    const used=new Map()
    for(const id of ids){
      const record=mapped.get(id)
      const link={}
      for(const kind of ['video','pose']){
        const key=kind==='video'?'video':'poseFile'
        const specified=record?.[kind]
        let path
        if(specified){
          path=relative(specified)
          if(!formats[kind].test(path)||['observations.csv','media.csv'].includes(path))
            throw Error('Check the '+kind+' path in media.csv: '+path)
          if(!folder.entries.has(path)){
            link[kind+'Issue']='File not found: '+path
            continue
          }
        }else{
          const candidates=auto[kind].get(id)||auto[kind].get(leaf(id))||[]
          if(candidates.length>1||candidates.length&&counts.get(leaf(id))>1&&!auto[kind].has(id)){
            link[kind+'Issue']='Ambiguous name. Specify a path in media.csv.'
            continue
          }
          path=candidates[0]
        }
        if(!path)continue
        if(used.has(path))throw Error('Assign separate files to '+id+' and '+used.get(path)+': '+path)
        used.set(path,id)
        link[key]=folder.entries.get(path)
      }
      links.set(id,link)
    }
    return links
  }
  async function open(files,read,folder=index(files)){
    const table=D.csv(await read(folder.observations))
    const missing=D.required.filter(f=>!table.header.includes(f))
    if(missing.length)throw Error('Missing columns: '+missing.join(', ')+'. Use Add data to map the columns in a single CSV.')
    const data=D.fromTable(table)
    const map=folder.manifest?await read(folder.manifest):null
    return {data,title:folder.title,links:match(folder,data.recordings,map)}
  }
  return {relative,collect,index,match,open}
})()
if(typeof module!=='undefined')module.exports=DatasetFolder

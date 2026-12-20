const ProjectFiles=(()=>{
  const fromBrowser=typeof module==='undefined'
  const A=fromBrowser?DataFiles:require('./assets')
  const F=fromBrowser?DatasetFolder:require('./folder')
  const contrast=fromBrowser?Contrast:require('./contrast')
  const results=fromBrowser?AnalysisFiles:require('./analyses')
  const context=fromBrowser?AnalysisContext:require('./context')
  const questions=fromBrowser?BehaviorQuestions:require('./questions')
  const notes=fromBrowser?ProjectMemos:require('./project-memos')
  const workspace=fromBrowser?ProjectWorkspace:require('./project-workspace')
  const blank=(name='Untitled project')=>({name,files:[],projectId:notes.id(),threads:[]})
  function copy(draft){
    return {...draft,files:draft.files.map(f=>({...f}))}
  }
  function target(asset,ids){
    if(asset.rec)return asset.rec
    if(asset.type!=='video')return ''
    const stem=asset.file.name.replace(A.video,'')
    if(ids.includes(stem))return stem
    const candidates=ids.filter(id=>A.leaf(id)===stem)
    return candidates.length===1?candidates[0]:''
  }
  async function prepare(draft){
    const tables=draft.files.filter(f=>f.type==='behavior')
    if(!draft.tables||tables.length!==draft.tables.length||tables.some((t,i)=>t.file!==draft.tables[i])){
      draft.data=await A.combine(tables,draft.units)
      draft.tables=tables.map(t=>t.file)
    }
    return draft
  }
  async function build(draft){
    await prepare(draft)
    const {data,files}=draft
    const ids=data?.recordings.map(r=>r.recording_id)||[]
    const links=new Map(ids.map(id=>[id,{...draft.issues?.get(id)}]))
    const analyses=results.catalog(files,data)
    let plan,hasLabels=false
    for(const item of files){
      const {file,type}=item
      if(type==='behavior'||type==='analysis'||type==='signal')continue
      try{
        if(type==='labels'){
          if(hasLabels)throw Error('Use one condition table.')
          hasLabels=true
          if(data)plan=contrast.labels(await A.read(file),data)
          continue
        }
        if(!data)continue
        const id=target(item,ids)
        const link=links.get(id)
        if(!link)throw Error(id?'No behavior data for '+id+'.':'Choose the recording for this video.')
        const key=type==='video'?'video':type+'File'
        if(link[key])throw Error('Two '+type+' files for '+id+'. Remove one.')
        link[key]=file
        delete link[type+'Issue']
      }catch(err){throw Error(file.name+' | '+err.message)}
    }
    return {title:draft.name.trim()||'Untitled project',data,links,analyses,plan,link:draft.link,project:{...copy(draft),plan}}
  }
  async function analysis(folder,path){
    const file=folder.entries.get(path)
    const prefix=path.slice(0,path.lastIndexOf('/')+1)
    const meta=JSON.parse((await A.read(file)).replace(/^\uFEFF/,''))
    const value=await results.expand(meta,async name=>{
      const csv=folder.entries.get(prefix+name)
      if(!csv)throw Error('Missing analysis table: '+prefix+name)
      return A.read(csv)
    })
    return meta.files?results.asset(value):{...results.asset(value,file),path}
  }
  async function managed(folder){
    const raw=await A.read(folder.entries.get('project.json'))
    const meta=JSON.parse(raw.replace(/^\uFEFF/,''))
    if(meta?.format!=='behaviall'||meta.version!==1||!Array.isArray(meta.files)||typeof meta.name!=='string')
      throw Error('Expected a behaviall version 1 project.json.')
    const draft=blank(meta.name)
    if(meta.analysis_context!=null)draft.analysis_context=context.validate(meta.analysis_context)
    if(meta.questions!=null)draft.questions=questions.validate(meta.questions)
    await workspace.restore(meta,folder.entries,draft)
    if(meta.units!==undefined){
      if(!meta.units||Array.isArray(meta.units)||typeof meta.units!=='object'||Object.values(meta.units).some(v=>typeof v!=='string'))
        throw Error('Expected a map of measurement names to units.')
      draft.units=meta.units
    }
    const taken=new Set()
    for(const row of meta.files){
      if(typeof row?.path!=='string')throw Error('Missing project file path.')
      const path=F.relative(row.path)
      if(taken.has(path)||path==='project.json')throw Error('Repeated project path: '+path)
      taken.add(path)
      const file=folder.entries.get(path)
      if(!file){
        if(!['video','pose','signal'].includes(row.type))throw Error('File not found: '+path)
        draft.issues??=new Map()
        const rec=row.recording_id
        draft.issues.set(rec,{...draft.issues.get(rec),[row.type+'Issue']:'Missing: '+path})
        continue
      }
      if(row.type==='analysis'){
        draft.files.push(await analysis(folder,path))
        continue
      }
      if(row.type==='signal'){
        draft.files.push({type:row.type,file,path,rec:row.recording_id||''})
        continue
      }
      if(!['behavior','video','pose','labels'].includes(row.type))throw Error('Unknown type in project.json: '+row.type)
      let item
      if(row.type==='video')item={...A.movies([file])[0],rec:row.recording_id||''}
      else{
        if(!/\.csv$/i.test(path))throw Error('Expected a CSV table: '+path)
        item=await A.inspect(file,row)
      }
      if(row.recording_id!=null&&typeof row.recording_id!=='string')throw Error('Use string recording IDs in project.json.')
      draft.files.push({...item,path})
    }
    draft.base=raw
    return prepare(draft)
  }
  async function open(files){
    const folder=F.collect(files)
    if(folder.entries.has('project.json'))return managed(folder)
    const draft=blank(folder.title)
    const extra=[]
    for(const [path,file] of folder.entries){
      if(path==='observations.csv'||path==='labels.csv'||/^(?:behavior|labels)\/.+\.(csv|json)$/i.test(path))extra.push(file)
    }
    let links
    if(folder.observations&&extra.length===1){
      const base=await F.open(files,A.read,folder)
      links=base.links
      draft.data=base.data
      draft.tables=[folder.observations]
      draft.files=[{type:'behavior',file:folder.observations,recordings:base.data.recordings.map(r=>r.recording_id)}]
    }else{
      draft.files=await A.entries(extra)
      await prepare(draft)
      if(!draft.data)throw Error('Choose a project folder with project.json or observations.csv.')
      links=F.match(folder,draft.data.recordings,folder.manifest?await A.read(folder.manifest):null)
    }
    for(const path of folder.entries.keys()){
      if(/^analyses\/.*\.json$/i.test(path))draft.files.push(await analysis(folder,path))
    }
    draft.issues=new Map()
    for(const [rec,{video,poseFile,...issues}] of links){
      if(video)draft.files.push({type:'video',file:video,rec})
      if(poseFile)draft.files.push({type:'pose',file:poseFile,rec})
      draft.issues.set(rec,issues)
    }
    return draft
  }
  function replace(draft,type,rec,file){
    const ids=draft.data.recordings.map(r=>r.recording_id)
    const i=draft.files.findIndex(it=>it.type===type&&target(it,ids)===rec)
    if(i>=0&&draft.files[i].file===file)return
    if(i>=0)draft.files.splice(i,1)
    if(file)draft.files.push({type,rec,file})
  }
  function fromSource(active){
    const draft=active.project?copy(active.project):blank(active.title)
    if(!active.project){
      if(active.projectId)draft.projectId=active.projectId
      const item=A.observations(active.data)
      draft.units=Object.fromEntries(active.data.units)
      draft.files=[item]
      draft.tables=[item.file]
      draft.data=active.data
    }
    return draft
  }
  return {blank,copy,prepare,target,open,build,fromSource,replace}
})()
if(typeof module!=='undefined')module.exports=ProjectFiles

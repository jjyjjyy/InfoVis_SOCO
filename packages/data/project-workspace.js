const ProjectWorkspace=(()=>{
  const notes=typeof module==='undefined'?ProjectMemos:require('./project-memos')
  const paths=Object.freeze({
    memos:'workspace/memos.json',
    layouts:'workspace/layouts.json',
    sessions:'workspace/sessions.json',
    modules:'workspace/modules.json'
  })
  const legacy='memos/memos.json'
  const limit=32000000
  const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
  function validate(kind,data){
    const invalid=()=>{throw Error('Invalid project '+kind+'.')}
    if(kind==='memos')return notes.checked(data.threads)
    if(kind==='layouts'){
      const l=data.layouts
      if(!record(l)||!record(l.views)||!record(l.saved)||l.current!=null&&!record(l.current)||
        l.dataset!=null&&typeof l.dataset!=='string'||l.tools!=null&&typeof l.tools!=='boolean')invalid()
      return l
    }
    if(kind==='sessions'){
      if(!Array.isArray(data.entries)||!data.entries.every(s=>record(s)&&typeof s.dataset==='string'))invalid()
      return data.entries
    }
    if(!record(data.versions)||!Object.values(data.versions).every(v=>typeof v==='string'))invalid()
    return data.versions
  }
  async function read(path,kind,entries,draft){
    const file=entries.get(path)
    if(!file)throw Error('Missing '+path+'. Restore the file before opening this project.')
    if(file.size>limit)throw Error(path+' exceeds 32 MB.')
    const raw=await file.text()
    let data
    try{data=JSON.parse(raw)}catch{throw Error('Invalid JSON in '+path+'.')}
    if(data?.format!=='behaviall.'+kind||data.version!==1||data.project_id!==draft.projectId)
      throw Error('Invalid version or project ID in '+path+'.')
    draft[kind==='memos'?'threads':kind]=validate(kind,data)
    draft.workspaceBase[path]=raw
  }
  async function restore(meta,entries,draft){
    if(meta.project_id!==undefined){
      if(!notes.validId(meta.project_id))throw Error('Invalid project_id in project.json.')
      draft.projectId=meta.project_id
    }
    draft.workspaceBase={}
    if(meta.workspace!==undefined){
      if(!meta.project_id||meta.memos!==undefined||!record(meta.workspace)||
        Object.keys(meta.workspace).length!==Object.keys(paths).length||
        Object.entries(paths).some(([key,path])=>meta.workspace[key]!==path))
        throw Error('Expected project_id and the four workspace paths in project.json.')
      for(const [kind,path]of Object.entries(paths))await read(path,kind,entries,draft)
    }else if(meta.memos!==undefined){
      if(meta.memos!==legacy||!meta.project_id)throw Error('Expected project_id and '+legacy+' in project.json.')
      await read(legacy,'memos',entries,draft)
    }
  }
  function pack(draft,files){
    if(!notes.validId(draft.projectId))throw Error('Missing or invalid project ID.')
    const docs={
      memos:{threads:draft.threads??[]},
      layouts:{layouts:draft.layouts??{views:{},saved:{}}},
      sessions:{entries:draft.sessions??[]},
      modules:{versions:draft.modules??{}}
    }
    const base={}
    for(const [kind,path]of Object.entries(paths)){
      validate(kind,docs[kind])
      const raw=JSON.stringify({format:'behaviall.'+kind,version:1,project_id:draft.projectId,...docs[kind]})+'\n'
      const file=new Blob([raw],{type:'application/json'})
      if(file.size>limit)throw Error(path+' exceeds 32 MB.')
      files.set(path,file)
      base[path]=raw
    }
    return {meta:{project_id:draft.projectId,workspace:paths},base}
  }
  async function check(existing,draft){
    const base=draft.workspaceBase||{}
    const targets=Object.values(paths)
    if(base[legacy]!=null)targets.push(legacy)
    for(const path of targets){
      const [dir,name]=path.split('/')
      const folder=existing.get(dir)
      if(folder&&folder.kind!=='directory')throw Error('Not a directory: '+dir)
      let handle
      if(folder){
        try{handle=await folder.getFileHandle(name)}catch(e){if(e.name!=='NotFoundError')throw e}
      }
      if(base[path]==null&&handle)throw Error('File exists: '+path+'. Save to an empty folder.')
      if(base[path]!=null&&(!handle||await (await handle.getFile()).text()!==base[path]))
        throw Error('Project '+name.slice(0,-5)+' changed on disk. Reopen the project or save to a new folder.')
    }
  }
  function fork(draft){
    return {...draft,projectId:notes.id(),name:draft.name+' copy',base:undefined,workspaceBase:{},dirty:true}
  }
  return {restore,pack,check,fork}
})()
if(typeof module!=='undefined')module.exports=ProjectWorkspace

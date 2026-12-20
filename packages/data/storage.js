const ProjectStorage=(()=>{
  const A=typeof module==='undefined'?DataFiles:require('./assets')
  const P=typeof module==='undefined'?ProjectFiles:require('./bundle')
  const workspace=typeof module==='undefined'?ProjectWorkspace:require('./project-workspace')
  const context=typeof module==='undefined'?AnalysisContext:require('./context')
  const annotations=typeof module==='undefined'?BehaviorQuestions:require('./questions')
  const dirs={analysis:'analyses',behavior:'behavior',pose:'pose',signal:'signals',labels:'labels',video:'videos'}
  const clean=name=>name.replace(/[^\p{N}\p{L}._-]+/gu,'-').replace(/^\.+/,'').replace(/[. ]+$/,'').slice(0,90)
  function unique(item,used){
    const dot=item.file.name.lastIndexOf('.')
    let base=clean(item.file.name.slice(0,dot))||item.type
    if(/^(?:con|nul|aux|prn|com\d|lpt\d)(\.|$)/i.test(base))base='file-'+base
    const extension=item.type==='analysis'?'.json':item.type==='video'?item.file.name.slice(dot).toLowerCase():'.csv'
    const stem=dirs[item.type]+'/'+base
    let n=1,path=stem+extension
    while(used.has(path.toLowerCase()))path=stem+'-'+(++n)+extension
    return path
  }
  function snapshot(draft){
    const ids=draft.data?.recordings.map(r=>r.recording_id)||[]
    const used=new Set()
    if(draft.base)for(const row of JSON.parse(draft.base.replace(/^\uFEFF/,'')).files)used.add(row.path.toLowerCase())
    const files=new Map()
    const meta=draft.files.map(item=>{
      const standard=item.path?.startsWith(dirs[item.type]+'/')&&item.path.split('/').length===2
      const path=standard?item.path:unique(item,used)
      if(files.has(path)||/[:\\\x00-\x1f]/.test(path)||['.','..',''].includes(A.leaf(path)))
        throw Error('Invalid project path: '+path)
      const rec=P.target(item,ids)
      files.set(path,item.file)
      used.add(path.toLowerCase())
      return {type:item.type,path,...(rec?{recording_id:rec}:{})}
    })
    const name=draft.name.trim()||'Untitled project'
    const units=Object.fromEntries([...(draft.data?.units||[])].filter(([,v])=>v))
    const work=workspace.pack(draft,files)
    const text=JSON.stringify({format:'behaviall',version:1,name,...work.meta,files:meta,
      ...(draft.analysis_context?{analysis_context:context.validate(draft.analysis_context)}:{}),
      ...(draft.questions?.length?{questions:annotations.validate(draft.questions)}:{}),...(Object.keys(units).length?{units}:{})},null,2)+'\n'
    files.set('project.json',new Blob([text],{type:'application/json'}))
    return {files,meta,text,workspaceBase:work.base,name:(clean(name)||'behaviall')+'.zip'}
  }
  async function writeFile(handle,file){
    const out=await handle.createWritable()
    try{
      await out.write(file)
      await out.close()
    }catch(e){
      await out.abort().catch(()=>{})
      throw e
    }
  }
  async function save(root,draft){
    const {files,meta,text,workspaceBase}=snapshot(draft)
    const existing=new Map()
    for await(const [name,h] of root.entries())existing.set(name,h)
    const manifest=existing.get('project.json')
    if(existing.size&&(!draft.base||manifest?.kind!=='file'||await (await manifest.getFile()).text()!==draft.base))
      throw Error('Choose an empty folder or the unchanged project folder you opened.')
    if(manifest)await workspace.check(existing,draft)
    const pending=[]
    for(let i=0;i<meta.length;i++){
      const path=meta[i].path,[dir,name]=path.split('/')
      const folder=existing.get(dir)
      const item=draft.files[i]
      let found
      if(folder){
        if(folder.kind!=='directory')throw Error('Not a directory: '+dir)
        try{found=await folder.getFileHandle(name)}catch(e){if(e.name!=='NotFoundError')throw e}
      }
      if(manifest&&item.path===path){
        if(!found|| (await found.getFile()).size!==item.file.size)throw Error('File changed: '+path+'. Save to a new folder.')
        continue
      }
      if(found)throw Error('File exists: '+path+'. Save to an empty folder.')
      pending.push({dir,name,file:files.get(path)})
    }
    for(const {dir,name,file} of pending){
      const folder=await root.getDirectoryHandle(dir,{create:true})
      await writeFile(await folder.getFileHandle(name,{create:true}),file)
    }
    for(const [path,raw]of Object.entries(workspaceBase)){
      if(manifest&&draft.workspaceBase?.[path]===raw)continue
      const [dir,name]=path.split('/')
      const folder=await root.getDirectoryHandle(dir,{create:true})
      await writeFile(await folder.getFileHandle(name,{create:true}),files.get(path))
    }
    if(!manifest||draft.base!==text){
      const handle=manifest||await root.getFileHandle('project.json',{create:true})
      await writeFile(handle,files.get('project.json'))
    }
    draft.workspaceBase=workspaceBase
    draft.dirty=false
    draft.base=text
    draft.files.forEach((it,i)=>{it.path=meta[i].path})
    return root.name
  }
  return {snapshot,save}
})()
if(typeof module!=='undefined')module.exports=ProjectStorage

const ProjectState=(()=>{
  const badge=el('project-status')
  let key,dirty=false,loading=false,recovery,warning='',timer
  const status=message=>{
    badge.textContent=message
    badge.hidden=!message
    badge.title=warning||'Project > Manage files'
    badge.classList.toggle('modified',dirty)
  }
  function snapshot(dataset=activeDataset){
    const migrate=item=>item.dataset===activeDataset?{...item,dataset}:item
    const current=Session.capture('')
    delete current.layout
    return {
      layouts:{...Dock.snapshot(),dataset,tools:ToolRail.snapshot(),current:migrate(current)},
      sessions:Session.snapshot().map(migrate),
      modules:SocoModules.snapshot()
    }
  }
  function flush(){
    if(timer)backup()
  }
  function backup(){
    clearTimeout(timer)
    timer=null
    if(!key||!dirty||loading)return
    try{localStorage.setItem(key,JSON.stringify(snapshot()))}
    catch{status('Save to folder or ZIP')}
  }
  function changed(cache=true){
    if(loading||!key)return
    if(!dirty){
      dirty=true
      status('Unsaved changes')
    }
    if(cache){
      clearTimeout(timer)
      timer=setTimeout(backup,250)
    }
  }
  function saved(){
    clearTimeout(timer)
    timer=null
    if(!key)return
    if(!recovery)try{localStorage.removeItem(key)}catch{}
    dirty=false
    status('Saved')
    el('storage').textContent=''
  }
  function leave(){
    flush()
    loading=true
  }
  function begin(project){
    SocoModules.clearProject()
    warning=''
    recovery=null
    key=Demo.projectId?'behaviall.workspace.'+Demo.projectId+'.'+activeDataset:null
    dirty=!!key&&(!project?.base||!project?.workspaceBase?.['workspace/layouts.json']||!!project.dirty)
    if(key)try{
      const local=JSON.parse(localStorage.getItem(key))
      if(local?.layouts?.dataset===activeDataset&&Array.isArray(local.sessions)&&
        JSON.stringify(local)!==JSON.stringify({layouts:project?.layouts,sessions:project?.sessions,modules:project?.modules}))recovery=local
    }catch{}
    const data=project?.layouts
    const compatible=!data?.dataset||data.dataset===activeDataset
    if(!compatible)warning='The behavior table changed. Views from a different table were skipped.'
    const layout=compatible?data:null
    ToolRail.reset(layout?.tools)
    Dock.reset(layout)
    if(Session.reset(project?.sessions))dirty=true
    Memos.reset(project?.threads)
    return layout?.current
  }
  function finish(project,current){
    if(current&&!Session.valid(current))warning='The saved view is incompatible. Open Session to check saved views.'
    loading=false
    status(!key?'':dirty?'Unsaved changes':'Saved')
    if(!key||!project?.modules)return
    SocoModules.resume(project.modules).then(missing=>{
      if(!missing?.length)return
      warning='Unavailable modules: '+missing.join(', ')+'. Check Manage modules.'
      status(dirty?'Unsaved changes':'Check modules')
    })
  }
  function recover(){
    if(!recovery||!confirm('Restore the layout and Session from this browser? This replaces the current views. Project files stay unchanged until you save.'))return false
    const {layouts,sessions}=recovery
    recovery=null
    ToolRail.reset(layouts.tools)
    Dock.reset(layouts)
    Session.reset(sessions)
    if(Session.valid(layouts.current))Session.restore(layouts.current)
    else Dock.refresh(true)
    changed()
    return true
  }
  document.addEventListener('change',e=>{
    if(e.target.matches('#rate,#display,#path,#episode,#seek'))changed()
  })
  window.addEventListener('pagehide',flush)
  return {leave,begin,finish,changed,saved,snapshot,recover,get dirty(){return dirty},get canRecover(){return !!recovery},get warning(){return warning}}
})()

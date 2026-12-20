const SocoModules=(()=>{
  const records=new Map(),mounted=new Map(),errors=new Map(),loaded=new Map()
  const storage=SocoPackages.storage()
  const catalogs=new Map(SocoCatalog.map(m=>[m.id,m]))
  const tools=SocoBuiltins.filter(m=>m.type==='tool')
  const tool=id=>tools.find(m=>m.id===id)
  const check=m=>SocoPackages.check(m,SocoSDK.store)
  const version=id=>records.get(id)?.version
  const release=m=>SocoPackages.release(m,records.get(m.id))
  const installed=()=>SocoCatalog.filter(m=>loaded.has(m.id)).map(release)
  const title=id=>id==='soco.video'?'Prediction results':(SocoViews.clips&&catalogs.get(id)?.clips?.name)||catalogs.get(id)?.name||tool(id)?.name||'Missing module'
  const conditions=()=>loaded.get('soco.conditions')
  const known=id=>SocoPackages.valid(id)
  let ready=false
  const dispose=id=>{
    const old=mounted.get(id)
    old?.abort.abort()
    mounted.delete(id)
  }
  function render(panel,c,node,changed,force){
    const key=c.kind
    const builtin=tool(key)
    if(builtin?builtin.owner!==state.view:state.view!=='analysis')return
    const old=mounted.get(panel)
    const type=catalogs.get(key)?.result_type
    const stamp=type?[key,c.settings,loaded.get(key),activeDataset]:[key,c.mode,c.layer,c.mouse,c.pairIndex,state.view,state.rows,state.selection,state.edgeScope,state.selectedEdges,state.ep,state.runs.join(','),c.settings,loaded.get(key)]
    if(!force&&old?.node===node&&old.stamp.every((v,i)=>v===stamp[i]))return
    dispose(panel)
    const abort=new AbortController()
    mounted.set(panel,{node,abort,stamp,key})
    const content=document.createElement('div')
    content.className='module-body'
    node.replaceChildren(content)
    const reason=builtin&&Demo.common&&StudySource.reason(key)
    if(reason){content.textContent=reason;return}
    const mod=builtin||loaded.get(key)
    if(!mod){
      const action=document.createElement('button')
      action.className='light'
      action.textContent=catalogs.has(key)?records.has(key)?'Manage module':'Install missing module':'Browse modules'
      action.onclick=()=>SocoLibrary.open(key)
      content.textContent=ready?(errors.get(key)||title(key)+' is not active. '):'Loading modules... '
      content.append(action)
      return
    }
    if(type){
      try{
        const present=widgets=>SavedViews.render(content,type,c,changed,abort.signal,widgets)
        if(mod.resultType===type)mod.render(content,{present})
        else present({})
        stamp[1]=c.settings
      }catch(e){content.textContent='Result unavailable | '+e.message}
      return
    }
    if(catalogs.get(key)?.placeholder){mod.render(content);return}
    const ctx=SocoSDK.bind(c,abort.signal,changed,panel)
    content.classList.toggle('selection-source',ctx.scope.source===true)
    const manifest=builtin||release(catalogs.get(key))
    if(!manifest.requires.layers.includes(ctx.layer)){
      content.textContent='Select a supported observation layer.'
      return
    }
    const fail=e=>{if(!abort.signal.aborted)content.textContent='View unavailable | '+e.message}
    try{Promise.resolve(mod.render(content,ctx)).catch(fail)}catch(e){fail(e)}
  }
  async function boot(){
    await storage.open()
    for(const m of SocoCatalog){
      try{
        const row=await storage.transaction(m.id)
        if(!row)continue
        records.set(m.id,row)
        if(!row.enabled)continue
        const current=release(m)
        if(!current){
          errors.set(m.id,'The installed version is no longer available. Choose Update to keep using this dashboard. Your settings are saved.')
          continue
        }
        if(m.minimum_version&&SocoPackages.later(m.minimum_version,current.version)){
          const {rec,api}=await storage.install(m)
          records.set(m.id,rec)
          loaded.set(m.id,api)
          continue
        }
        const reason=check(current)
        if(reason)throw Error(reason)
        loaded.set(m.id,await storage.prepare(current,await storage.read(current)))
      }catch(e){errors.set(m.id,e.message)}
    }
    ready=true
    window.Dock?.refresh(true)
  }
  async function change(id,op,source){
    const m=catalogs.get(id)
    if(!m)throw Error('Unknown module')
    if(op==='uninstall'){
      await storage.remove(m)
      loaded.delete(id)
      records.delete(id)
    }else if(op==='disable'){
      const row={...records.get(id),enabled:false}
      await storage.transaction(id,row)
      records.set(id,row)
      loaded.delete(id)
    }else{
      const reason=check(m)
      if(reason)throw Error(reason)
      const {rec,api}=await storage.install(m,source)
      loaded.set(id,api)
      records.set(id,rec)
    }
    borrowed.delete(id)
    delete pending[id]
    errors.delete(id)
    for(const [panel,v] of mounted)if(v.key===id)dispose(panel)
    Dock.refresh(true)
    ProjectState.changed()
  }
  async function download(id){
    const m=catalogs.get(id)
    const js=await storage.read(m)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(packageZip(m,js))
    link.download=id+'-'+m.version+'.zip'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),3000)
  }
  const borrowed=new Map()
  let generation=0,pending={}
  const snapshot=()=>({...pending,...Object.fromEntries([...loaded.keys()].map(id=>[id,version(id)]))})
  function clearProject(){
    generation++
    pending={}
    for(const [id,previous]of borrowed){
      if(previous.row)records.set(id,previous.row)
      else records.delete(id)
      if(previous.api)loaded.set(id,previous.api)
      else loaded.delete(id)
      if(previous.error)errors.set(id,previous.error)
      else errors.delete(id)
    }
    borrowed.clear()
  }
  function rememberModule(id){
    if(!borrowed.has(id))borrowed.set(id,{row:records.get(id),api:loaded.get(id),error:errors.get(id)})
  }
  async function resume(versions){
    const ticket=++generation
    pending={...versions}
    await restoring
    if(ticket!==generation)return
    for(const [id,api]of loaded){
      if(!api||pending[id]===version(id))continue
      rememberModule(id)
      loaded.delete(id)
      records.set(id,{...records.get(id),enabled:false})
    }
    const missing=[]
    for(const [id,requested]of Object.entries(versions)){
      if(ticket!==generation)return
      if(!Object.hasOwn(pending,id))continue
      if(loaded.has(id)&&version(id)===requested)continue
      const current=catalogs.get(id)
      const m=current&&[current,...(current.history||[])].find(r=>r.version===requested)
      if(!m||current.minimum_version&&SocoPackages.later(current.minimum_version,m.version)||check(m)){
        missing.push(id)
        continue
      }
      try{
        const api=await storage.prepare(m,await storage.read(m))
        if(ticket!==generation)return
        if(!Object.hasOwn(pending,id))continue
        rememberModule(id)
        records.set(id,{id,version:m.version,enabled:true,sha256:m.sha256,url:m.url})
        loaded.set(id,api)
        errors.delete(id)
      }catch{missing.push(id)}
    }
    if(ticket!==generation)return
    if(borrowed.size)Dock.refresh(true)
    return missing
  }
  const restoring=boot()
  return {tools,tool,conditions,installed,loadedModule:id=>loaded.get(id),records,errors,restoring,snapshot,resume,clearProject,check,title,known,version,download,change,render,dispose}
})()
document.addEventListener('pose-ready',e=>SocoSDK.emit('pose',e.detail))

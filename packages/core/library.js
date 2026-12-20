const SocoLibrary=(()=>{
  const lib=el('library'),shop=el('modules'),home=el('workspace-home'),work=document.querySelector('main.page')
  const manager=SocoModules
  function message(text='',error=false){
    const notice=el('module-message')
    notice.dataset.error=String(error)
    notice.textContent=text
  }
  const list=AnalysisTools.catalog().map(m=>m.id==='soco.video'?{...m,name:manager.title(m.id),question:'Which targets did each predictor get right? Check scores, settings and linked cases.'}:SocoViews.clips&&m.clips?{...m,...m.clips}:m)
  let filter='browse',picked=list[0].id,busy=false,confirm=false,pending=null
  const icon=name=>'<svg class="icon" aria-hidden="true"><use href="#'+name+'"/></svg>'
  const moduleIcon=key=>icon(key==='conditions'?'mod-analysis':el('mod-'+key)?'mod-'+key:'database')
  const installed=m=>manager.records.has(m.id)
  function status(m){
    const row=manager.records.get(m.id)
    const reason=manager.check(m)
    if(reason)return reason
    if(row&&SocoPackages.later(m.version,row.version))return 'Update available'
    if(row?.enabled===false)return 'Disabled'
    if(manager.errors.has(m.id))return 'Needs attention'
    return row?'Installed':'Available'
  }
  const action=(op,label,style='light')=>'<button class="'+style+'" data-operation="'+op+'">'+label+'</button>'
  function draw(){
    const meta=SocoSDK.store.metadata
    const shown=list.filter(m=>installed(m)===(filter==='installed'))
    const m=shown.find(m=>picked===m.id)||shown[0]
    const registered=manager.installed().length
    const ext=window.BehaviorWorkbench?.file
    el('module-list').setAttribute('aria-label',filter==='browse'?'Available modules':'Installed modules')
    el('module-count').textContent=String(list.filter(installed).length)
    for(const b of lib.querySelectorAll('[data-collection]'))b.setAttribute('aria-pressed',b.dataset.collection===filter)
    if(m)picked=m.id
    el('module-list').innerHTML=shown.map(o=>{
      const key=o.id.split('.')[1]
      return `<button class="module-item" aria-pressed="${picked===o.id}" data-module="${o.id}"><span class="module-icon ico-${key}">${moduleIcon(key)}</span><span><strong>${o.name}</strong><small>${status(o)} | ${StudyUI.h(ModulePreview.readiness(o))}</small></span></button>`
    }).join('')
    el('module-context').textContent=(ext?.data.recordings||meta.recordings).length+' recordings | '+(ext?.tracks[0].rows||state.rows).length.toLocaleString('en-US')+' windows | '+registered+' active'
    if(!m){
      el('module-detail').innerHTML=filter==='browse'?'<h2>All modules installed</h2><button class="action" data-collection="installed">Manage installed modules</button>':'<h2>No modules installed</h2><p class="mod-description">Find a dashboard in Available.</p><button class="action" data-collection="browse">Browse modules</button>'
      el('module-info').replaceChildren()
      return
    }
    const mode=status(m),active=mode==='Installed'
    const row=manager.records.get(m.id)
    const task=active?'Open':mode==='Disabled'?'Enable':mode==='Update available'?'Update':row?'Repair':'Install'
    const tools=[]
    if(active||mode==='Update available'&&manager.installed().some(o=>o.id===m.id))tools.push(action('open','Open','action'))
    if(!active&&!manager.check(m))tools.push(action('install',task,'action'))
    if(!row)tools.push(action('download',icon('download')+'Download ZIP'))
    if(row?.enabled&&manager.installed().some(o=>o.id===m.id))tools.push(action('disable','Disable'))
    if(row)tools.push('<details class="mod-more"><summary>More</summary>'+action('uninstall','Uninstall','light remove-mod')+'</details>')
    const features=['selection','timeSync','compare'].map((k,i)=>m.capabilities[k]?['Shared selection','Time sync','Compare'][i]:null).filter(Boolean)
    const input=m.requires.data.map(d=>d.replaceAll('_',' ')).join(', ')
    const name=m.id.split('.')[1]
    const heading=`<div class="module-top"><span class="module-icon ico-${name}">${moduleIcon(name)}</span><div><h2>${m.name}</h2><small>${StudyUI.h(m.author||'behaviall')} | ${mode}</small></div></div>`
    const details=m.placeholder?'':`<details class="mod-help"><summary>Technical details</summary><dl class="module-meta"><dt>Version</dt><dd>${m.version}</dd><dt>Requires</dt><dd>${input}</dd><dt>Supports</dt><dd>${features.join(' | ')}</dd><dt>Module ID</dt><dd>${m.id}</dd><dt>SDK</dt><dd>${m.sdk}</dd></dl></details>`
    const controls=pending?'<span>Verified ZIP | '+m.name+' v'+m.version+'</span>'+action('cancel','Cancel')+action('import','Install verified package','action'):confirm?'<span>Uninstall this module? Your settings, sessions and data will stay.</span>'+action('cancel','Cancel')+action('remove','Confirm uninstall','light remove-mod'):tools.join('')
    el('module-detail').innerHTML=heading+'<p class="mod-description">'+StudyUI.h(m.question||m.description)+'</p><div class="module-actions">'+controls+'</div>'
    el('module-info').innerHTML='<div id="module-preview"></div>'+details
    ModulePreview.preview(el('module-preview'),m,request?.id===m.id?request.settings:null)
    if(manager.errors.has(m.id)&&!el('module-message').textContent)message(manager.errors.get(m.id),true)
  }
  function switchScreen(open,dashboard){
    if(open)player.pause()
    document.body.classList.toggle('library-open',open)
    lib.hidden=!open
    work.hidden=open
    shop.setAttribute('aria-expanded',String(open))
    if(!open){
      if(dashboard)Dock.openModule(dashboard,request?.id===dashboard?request.settings:undefined)
      else Dock.refresh(true)
      drawCharts()
    }
  }
  function drawCharts(){window.dispatchEvent(new Event('resize'))}
  let request
  function open(id,settings){
    request=settings?{id,settings}:null
    if(state.view!=='analysis')return
    pending=null
    filter=manager.records.has(id)||!id&&list.every(installed)?'installed':'browse'
    if(manager.known(id))picked=id
    confirm=false
    switchScreen(true)
    message()
    draw()
    manager.restoring.then(()=>{if(!lib.hidden)draw()})
    window.scrollTo(0,0)
  }
  function launch(m){
    if(state.view!=='analysis')return
    switchScreen(false,m.id)
    request=null
  }
  lib.addEventListener('click',async event=>{
    const b=event.target.closest('button')
    if(!b||busy)return
    const {collection,module:id,operation}=b.dataset
    message()
    if(collection||id){
      pending=null
      if(collection)filter=collection
      if(id)picked=id
      confirm=false
      draw()
      return
    }
    if(!operation)return
    const m=list.find(m=>picked===m.id)
    if(operation==='open')return launch(m)
    if(operation==='uninstall'||operation==='cancel'){pending=null;confirm=operation==='uninstall';draw();return}
    busy=true
    lib.setAttribute('aria-busy','true')
    b.disabled=true
    try{
      await manager.restoring
      if(operation==='download'){
        await manager.download(m.id)
        message('ZIP prepared for '+m.name+'. Installation unchanged.')
      }else{
        const op=operation==='remove'?'uninstall':operation==='import'?'install':operation
        const was=status(m)
        await manager.change(m.id,op,pending?.source)
        filter=op==='uninstall'?'browse':'installed'
        if(op==='uninstall')message(m.name+' uninstalled. Dashboard settings are preserved.')
        else if(op==='disable')message(m.name+' disabled.')
        else{
          const result=operation==='import'?'installed from ZIP':was==='Disabled'?'enabled':was==='Update available'?'updated':was==='Needs attention'?'repaired':'installed'
          message(m.name+' '+result+'.')
        }
      }
    }catch(e){message(e.message,true)}
    finally{pending=null;confirm=false;busy=false;lib.removeAttribute('aria-busy');if(!lib.hidden)draw()}
  })
  el('module-import').onclick=()=>{if(!busy)el('module-file').click()}
  el('module-file').onchange=async e=>{
    const input=e.target,file=input.files[0]
    if(!file||busy)return
    busy=true
    confirm=false
    pending=null
    message('Verifying downloaded package...')
    try{
      await manager.restoring
      const pkg=await readPackage(file,SocoCatalog)
      const reason=manager.check(SocoCatalog.find(m=>m.id===pkg.id))
      if(reason)throw Error(reason)
      filter=manager.records.has(pkg.id)?'installed':'browse'
      picked=pkg.id
      pending=pkg
      message()
      draw()
    }catch(err){draw();message(err.message,true)}
    finally{input.value='';busy=false}
  }
  shop.onclick=()=>open(shop.dataset.browse)
  home.onclick=()=>switchScreen(false)
  document.querySelector('nav[aria-label="Analysis views"]').addEventListener('click',e=>{
    if(e.target.closest('a')&&!lib.hidden)switchScreen(false)
  })
  window.addEventListener('hashchange',()=>{if(!lib.hidden)switchScreen(false)})
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!lib.hidden&&!document.querySelector('dialog[open]'))switchScreen(false)})
  return {open}
})()

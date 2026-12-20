const ProjectEditor=(()=>{
  const {h,id,option,alert,download}=StudyUI
  const P=ProjectFiles,A=DataFiles
  const titles={analysis:'Analysis',behavior:'Behavior',video:'Video',signal:'Legacy file (unused)',pose:'Skeleton',labels:'Conditions'}
  function browse(kind,title,types){
    return `<label class="light st-file"><span aria-hidden="true">+</span>${title}<input id="add-${kind}" type="file" accept="${types}" multiple></label>`
  }
  async function current(active,store){
    let draft
    if(active)draft=P.fromSource(active)
    else if(BehaviorWorkbench.original.project)draft=P.copy(BehaviorWorkbench.original.project)
    else{
      draft=P.blank('OFT example')
      draft.files=[{type:'behavior',file:A.csv('observations.csv',...RecordingTable.exportTable(store,Recording.layers))}]
      draft.files.push(...BehaviorWorkbench.original.analyses.map(a=>AnalysisFiles.asset(a)))
      await P.prepare(draft)
    }
    draft.questions=structuredClone((active||BehaviorWorkbench.original).questions||[])
    const ctx=(active||BehaviorWorkbench.original).analysisContext
    if(ctx)draft.analysis_context=structuredClone(ctx)
    const dataset=active?activeDataset:StudyProject.signature(draft.data)
    Object.assign(draft,ProjectState.snapshot(dataset))
    draft.dirty=ProjectState.dirty
    draft.threads=Memos.snapshot()
    if(!active&&draft.threads.length){
      draft.threads=draft.threads.map(row=>({...row,view:{...row.view,dataset}}))
    }
    draft.link=active?!!active.link:true
    const labels=active||BehaviorWorkbench.original
    if(labels.plan!==labels.project?.plan){
      const table=labels.plan&&A.csv('labels.csv',Contrast.header,Contrast.exportLabels(labels.plan))
      P.replace(draft,'labels','',table)
    }
    for(const [ep,rec] of Demo.recordings.entries()){
      const media=Demo.common?Demo.media.get(ep):null
      const recId=rec.recording_id||store.metadata.recordings[ep].recording_id
      if(media?.video)P.replace(draft,'video',recId,media.video)
      if(media?.poseFile)P.replace(draft,'pose',recId,media.poseFile)
    }
    return draft
  }
  function open(node,draft,apply,back,owner,mapping){
    const initial=draft.files.map(f=>[f.file,f.rec])
    function remember(){
      if(!owner||initial.length!==draft.files.length||draft.files.some((f,i)=>f.file!==initial[i][0]||f.rec!==initial[i][1]))return
      owner.project={...P.copy(draft),plan:owner.plan}
      owner.projectId=draft.projectId
      owner.title=draft.name
      if(Demo.projectId===draft.projectId){
        id('dataset').textContent=draft.name+' - '+Demo.episodes+' recording'+(Demo.episodes===1?'':'s')
        id('dataset').title=draft.name
      }
      Memos.saved()
      ProjectState.saved()
    }
    const root=id('project-editor')
    const direct=window.isSecureContext&&typeof window.showDirectoryPicker==='function'
    root.hidden=false
    id('project-start').hidden=true
    id('study-heading').textContent='Project files'
    root.innerHTML=`<div class="project-fields">
      <label>Project name<input id="project-name" maxlength="120" value="${h(draft.name)}"></label>
      ${browse('video','Add video','.mp4,.webm,.m4v,.mov,.ogv')}
      ${browse('data','Add data','.csv,.json')}</div>
      <div class="file-list" id="project-list"></div>
      <p class="project-hint" id="project-hint"></p>
      <p id="project-message" role="status" hidden></p>
      <div class="project-actions">
        <button id="project-back" type="button">Back</button>
        <a href="inputs/INPUTS.md" target="_blank" rel="noopener">File formats</a>
        ${owner?'<button type="button" id="copy-project" class="light">Make a copy</button>':''}
        <button type="button" id="download-project" class="light">Download ZIP</button>
        ${direct?'<button type="button" id="save-project" class="light">Save to folder</button>':''}
        <button type="button" id="use-project" class="action">Open workspace</button>
      </div>
      <p class="project-storage">${direct?'Save to the current project or an empty folder. Original data files stay intact.':'This browser saves projects as ZIP files. Extract the ZIP before opening the project.'}</p>`
    const active=()=>root.isConnected&&!root.hidden&&node.open
    const list=id('project-list'),message=id('project-message'),use=id('use-project')
    const notice=s=>{message.textContent=s;message.hidden=!s}
    const changed=()=>{draft.dirty=true;notice('');alert(node,'')}
    const ids=()=>draft.data?.recordings.map(r=>r.recording_id)||[]
    function render(){
      const recs=ids()
      const count=draft.files.length
      const rows=draft.files.map((asset,i)=>{
        const id=P.target(asset,recs),type=asset.type
        let cell=type==='labels'?'Conditions':h(id)
        if(type==='analysis')cell=h(asset.result.title)
        if(type==='behavior'){
          const records=asset.recordings||recs
          cell=records.length===1?h(records[0]):records.length+' recordings'
        }
        if(type==='video'&&recs.length)cell=`<select data-video="${i}" aria-label="Recording for ${h(asset.file.name)}">
          ${option('','Select recording',id)}${recs.map(k=>option(k,k,id)).join('')}</select>`
        else if(type==='video')cell=h(id||'Pending')
        else if(id&&recs.length&&!recs.includes(id))cell=`<span class="unmatched">${h(id)} (unmatched)</span>`
        return `<tr><td><b>${h(asset.sourceName||asset.file.name)}</b></td><td>${titles[type]}</td><td>${cell}</td>
          <td><button type="button" data-remove="${i}" aria-label="Remove ${h(asset.file.name)}" title="Remove from project"><svg class="icon" aria-hidden="true"><use href="#close"/></svg></button></td></tr>`
      }).join('')
      list.innerHTML=count?`<table><thead><tr><th>File</th><th>Type</th><th>Recording or result</th><th></th></tr></thead><tbody>${rows}</tbody></table>`:
        '<div class="empty-project"><strong>No files yet</strong><p>Choose <b>Add data</b> for CSV or JSON files and <b>Add video</b> for recordings.</p></div>'
      use.disabled=!draft.data
      id('project-hint').textContent=draft.data?
        `${recs.length} recording${recs.length===1?'':'s'} | ${draft.data.observations.toLocaleString('en-US')} observations. ${draft.sessions?.length||0} saved views | ${(draft.questions?.length||0)+(draft.analysis_context?.questions?.length||0)} research questions | ${draft.threads.length} memo${draft.threads.length===1?'':'s'}. ${draft.link?'Example media are not included in saved files.':'File types are detected automatically.'}`:
        'A behavior table is required to open the workspace. You can save now and add it later.'
    }
    async function work(text,fn){
      if(root.inert)return
      alert(node,'')
      root.inert=true
      root.setAttribute('aria-busy','true')
      notice(text)
      try{await fn()}catch(e){
        if(active()){
          notice('')
          if(e.name!=='AbortError')alert(node,e)
        }
      }finally{
        root.inert=false
        root.removeAttribute('aria-busy')
      }
    }
    async function update(files,changes={}){
      const next=await P.prepare({...draft,...changes,files})
      if(!root.isConnected||!node.open)return
      draft=next
      draft.dirty=true
      render()
      notice('')
    }
    for(const kind of ['video','data']){
      const chooser=id('add-'+kind)
      chooser.onchange=()=>{
        const files=[...chooser.files]
        chooser.value=''
        if(files.length)work('Checking files...',async()=>{
          let items
          try{items=kind==='video'?A.movies(files):await A.entries(files)}
          catch(err){
            if(!(err instanceof A.UnknownTable)||files.length!==1)throw err
            notice('')
            return mapping(files[0],(data,link)=>{
              const item=A.observations(data,files[0].name)
              const units={...draft.units,...Object.fromEntries(data.units)}
              return update([...draft.files,item],{units,link:draft.link||link})
            })
          }
          await update([...draft.files,...items])
        })
      }
    }
    list.onclick=e=>{
      const button=e.target.closest('[data-remove]')
      if(button)work('Updating files...',()=>update(draft.files.filter((_,i)=>i!==+button.dataset.remove)))
    }
    list.onchange=e=>{
      if(!e.target.matches('[data-video]'))return
      draft.files[+e.target.dataset.video].rec=e.target.value
      changed()
    }
    id('project-name').oninput=e=>{draft.name=e.target.value;changed()}
    if(owner)id('copy-project').onclick=()=>{
      draft=ProjectWorkspace.fork(draft)
      owner=null
      id('copy-project').remove()
      id('project-name').value=draft.name
      id('project-name').select()
      notice('Independent copy. Save to an empty folder or download a ZIP.')
    }
    id('project-back').onclick=back
    use.onclick=()=>work('Checking recordings...',async()=>{
      const source=await P.build(draft)
      if(active())apply(source)
    })
    id('download-project').onclick=()=>work('Checking files...',async()=>{
      await P.build(draft)
      const snapshot=ProjectStorage.snapshot(draft)
      const zip=await ProjectZip.create(snapshot.files,name=>notice('Packing '+name))
      if(!active())return
      download(snapshot.name,zip,'application/zip')
      notice('ZIP ready. Extract it to open the saved copy. The original folder is unchanged.')
    })
    if(direct)id('save-project').onclick=()=>work('Choose a destination...',async()=>{
      const folder=await window.showDirectoryPicker({mode:'readwrite',id:'behaviall-project'})
      if(!active())return
      notice('Checking files...')
      await P.build(draft)
      if(!active())return
      notice('Saving files...')
      const name=await ProjectStorage.save(folder,draft)
      if(!active())return
      remember()
      notice('Saved to '+name+'.'+(!owner&&draft.data?' Open workspace to switch to this project.':''))
    })
    render()
    node.scrollTop=0
    id('project-name').focus()
    id('project-name').select()
  }
  return {open,current}
})()

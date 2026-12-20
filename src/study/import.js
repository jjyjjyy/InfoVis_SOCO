const StudyImport=(()=>{
  const D=BehaviorData
  const {h,id,picker,button,dialog,alert,read,actions}=StudyUI
  const aliases={recording_id:['recording','file','video'],entity_id:['animal','subject','entity'],layer:[],start_s:['start','begin'],end_s:['end','stop'],run_id:['method','model'],state_id:['state','cluster','label']}
  function open(active,apply,store,start=false){
    let pending
    const choice=(name,title,desc,icon)=>`<button type="button" class="project-choice" data-do="${name}">
      <svg class="icon" aria-hidden="true"><use href="#${icon}"/></svg>
      <span><b>${title}</b><small>${desc}</small></span><svg class="icon" aria-hidden="true"><use href="#next"/></svg>
    </button>`
    const node=dialog(start?'Explore behavior clusters':'Projects',`<div id="project-start">
      ${start?'<p class="project-intro">Compare how models label the same moments in a recording.</p>':''}
      ${start?'':`<div class="current-file"><div>Current project<b>${h(active?.title||'OFT example')}</b></div>${button('manage','Manage files')}</div>`}
      ${!start&&ProjectState.warning?'<p role="status">'+h(ProjectState.warning)+'</p>':''}
      ${!start&&ProjectState.canRecover?button('recover','Restore layout and Session from this browser'):''}
      <div class="project-choices">
        <label class="project-choice open-project" for="dataset-folder">
          <svg class="icon" aria-hidden="true"><use href="#project-folder"/></svg>
          <span><b>Open project</b><small>Select a folder containing project.json or observations.csv.</small></span>
          <svg class="icon" aria-hidden="true"><use href="#next"/></svg>
          <input type="file" id="dataset-folder" webkitdirectory multiple>
        </label>
        ${choice('empty','Start with empty folder','Add data and video files one at a time.','project-new')}
        ${choice('restore','Open example','Two 10-minute open-field recordings, four mice and four clustering models.','mod-review')}
      </div>
      ${BehaviorWorkbench.original.warning?'<p role="status">'+h(BehaviorWorkbench.original.warning)+'</p>':''}
      <p id="folder-status" role="status" hidden></p>
      <div id="local-datasets" hidden></div>
    </div><div id="project-editor" hidden></div><div id="st-map" hidden></div>`)
    function edit(draft,owner=null){
      pending=null
      alert(node,'')
      status.hidden=true
      mapBox.hidden=true
      ProjectEditor.open(node,draft,apply,()=>{
        id('project-editor').hidden=true
        id('project-start').hidden=false
        id('study-heading').textContent='Projects'
        alert(node,'')
        node.scrollTop=0
      },owner,mapping)
    }
    node.querySelector('[data-do=close]').hidden=start
    node.oncancel=e=>{if(document.body.classList.contains('choose-data'))e.preventDefault()}
    document.dispatchEvent(new CustomEvent('dataset-picker',{detail:id('local-datasets')}))
    const mapBox=id('st-map')
    const folder=id('dataset-folder'),status=id('folder-status')
    const current=token=>token===pending&&node.open&&mapBox.isConnected
    function begin(){
      mapBox.hidden=true
      mapBox.replaceChildren()
      alert(node,'')
      status.hidden=false
      status.textContent='Matching files to recordings...'
      return pending={}
    }
    folder.onchange=async()=>{
      const files=Array.from(folder.files)
      folder.value=''
      if(!files.length)return
      const token=begin()
      try{
        const project=await ProjectFiles.open(files)
        if(!current(token))return
        if(!project.data)return edit(project)
        let source
        try{source=await ProjectFiles.build(project)}catch(err){
          if(current(token)){edit(project);alert(node,err)}
          return
        }
        if(current(token))apply(source)
      }catch(err){
        if(current(token))alert(node,err)
      }finally{if(current(token))status.hidden=true}
    }
    actions(node,{
      empty(){edit(ProjectFiles.blank())},
      recover(){if(ProjectState.recover())node.close()},
      async manage(){
        const token=begin()
        try{
          const draft=await ProjectEditor.current(active,store)
          if(current(token))edit(draft,active||BehaviorWorkbench.original)
        }catch(err){
          if(current(token)){status.hidden=true;alert(node,err)}
        }
      },
      restore(){
        pending=null
        status.hidden=true
        alert(node,'')
        try{apply(null)}
        catch(error){
          if(start)document.body.classList.add('choose-data')
          alert(node,'Could not open the example. '+error.message)
        }
      }
    })
    async function mapping(file,add){
      const parsed=D.csv(await read(file)),title=file.name
      if(!node.open||!mapBox.isConnected)return
      const panel=id('project-editor')
      function close(){
        mapBox.hidden=true
        mapBox.replaceChildren()
        mapBox.onchange=null
        panel.hidden=false
        id('study-heading').textContent='Project files'
        alert(node,'')
        node.scrollTop=0
      }
      const {header,rows}=parsed
      const cache='behaviall.columns.'+JSON.stringify(header)
      let saved
      try{saved=JSON.parse(localStorage.getItem(cache))}catch{}
      const defaults=['Select column','Select column','Use fixed layer','Select column','Select column','Use fixed model','Select column']
      const roles=['Recording','Entity','Layer','Start','End','Model','State']
      const key=i=>'st-col-'+i
      const val=name=>id(name).value
      panel.hidden=true
      mapBox.hidden=false
      id('study-heading').textContent='Map behavior columns'
      node.scrollTop=0
      mapBox.innerHTML=`<div class="st-line"><strong>${h(title)} | ${rows.length.toLocaleString('en-US')} rows</strong>${picker('st-shape','Assignments',[['long','One state column'],['wide','One column per model']],saved?.shape||'long')}</div>
        <div class="st-fields">${D.required.map((k,i)=>picker(key(i),roles[i],[['',defaults[i]],...header],saved?.map?.[k]??header.find(f=>[k,...aliases[k]].includes(f)))).join('')}
        ${picker('st-layer','Fixed layer',D.layers,saved?.layer||'individual')}
        <label>Fixed model<input id="st-fixed-run" value="${h(saved?.run||'Model 1')}"></label>
        ${picker('st-clock','Time unit',[['clip','Clip seconds'],['source','Source seconds'],['frames','Frames']],saved?.clock||'clip')}</div>
        <div id="st-frames" class="st-line"><label>Frames per second<input type="number" id="st-fps" min="0" step="any" value="${h(saved?.fps||30)}"></label>
        <label><input id="st-one" type="checkbox" ${saved?.oneBased?'checked':''}> First frame = 1</label><label><input type="checkbox" id="st-inclusive" ${saved?.inclusive?'checked':''}> End frame included</label></div>
        <div id="st-extra"></div><div class="st-line st-end">${button('cancel-map','Cancel')}${button('load','Add table','action')}</div>`
      const recorded=store.metadata.recordings.some(r=>rows.some(x=>x.recording_id===r.recording_id))
      if(recorded)id('st-extra').insertAdjacentHTML('beforebegin','<label><input id="st-link" type="checkbox" checked> Attach OFT media when the recording ID, time origin and duration match.</label>')
      const wide=()=>val('st-shape')==='wide'
      const columns=()=>Object.fromEntries(D.required.map((k,i)=>[k,wide()&&i>4?'':val(key(i))]))
      const config=new Map()
      const options=()=>{
        const used=Object.values(columns())
        const columnsLeft=header.filter(f=>!used.includes(f)&&f!=='origin_s')
        for(const i of [5,6])id(key(i)).parentNode.hidden=wide()
        id('st-fixed-run').parentNode.hidden=wide()||!!val(key(5))
        id('st-layer').parentNode.hidden=!!val(key(2))
        id('st-frames').hidden=val('st-clock')!=='frames'
        const items=columnsLeft.map(f=>{
          const i=header.indexOf(f)
          const type=config.get(f)?.role??(saved?.wide.includes(f)?'state':saved?saved.fields.includes(f)?'feature':'skip':
            !D.meta.has(f)&&rows.some(r=>r[f])&&rows.every(r=>!r[f]||Number.isFinite(+r[f]))?'feature':'skip')
          return `<tr><th>${h(f)}</th><td>${h(rows[0][f])}</td><td>${picker('role-'+i,'',[['skip','Ignore'],['feature','Measure'],...(wide()?[['state','State / model']]:[])],type)}</td>
          <td><input id="unit-${i}" aria-label="Unit for ${h(f)}" placeholder="Unit" value="${h(config.get(f)?.unit??saved?.units?.[f]??'')}"></td></tr>`
        })
        id('st-extra').innerHTML=items.length?`<div class="st-scroll"><table><thead><tr><th>Column</th><th>Example</th><th>Role</th><th>Unit</th></tr></thead><tbody>${items.join('')}</tbody></table></div>`:''
      }
      const sync=()=>header.forEach((f,i)=>{
        if(id('role-'+i))config.set(f,{role:val('role-'+i),unit:val('unit-'+i).trim()})
      })
      options()
      mapBox.onchange=e=>{
        if(!e.target.closest('#st-extra')){sync();options()}
      }
      mapBox.querySelector('[data-do=cancel-map]').onclick=close
      mapBox.querySelector('[data-do=load]').onclick=async()=>{
        mapBox.inert=true
        try{
          sync()
          const select=role=>header.filter((f,i)=>id('role-'+i)&&val('role-'+i)===role)
          const opt={map:columns(),shape:val('st-shape'),wide:select('state'),fields:select('feature'),layer:val('st-layer'),run:val('st-fixed-run').trim(),
            clock:val('st-clock'),fps:val('st-fps'),oneBased:id('st-one').checked,inclusive:id('st-inclusive').checked,
            units:Object.fromEntries([...config].map(([k,v])=>[k,v.unit]))}
          if(wide()&&!opt.wide.length)throw Error('Set at least one column to State / model.')
          const data=D.fromTable(parsed,opt)
          try{localStorage.setItem(cache,JSON.stringify(opt))}catch{}
          await add(data,recorded&&id('st-link').checked)
          if(mapBox.isConnected)close()
        }catch(err){if(mapBox.isConnected)alert(node,err)}
        finally{mapBox.inert=false}
      }
    }
  }
  return {open}
})()

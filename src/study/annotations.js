const QuestionAnnotations=(()=>{
  const {h,fmt,picker,dialog,alert}=StudyUI
  const Q=BehaviorQuestions
  const demoKey='behaviall.questions.1.'+Recording.id
  function example(defaults){
    try{
      const local=localStorage.getItem(demoKey)
      if(local)return Q.validate(JSON.parse(local))
    }catch{}
    return structuredClone(defaults)
  }
  const project=()=>BehaviorWorkbench.file||BehaviorWorkbench.original
  const questions=()=>project().questions
  const labels=layer=>Demo.layers[layer]?.stateIds||Demo.layers[layer]?.names
  const data=q=>Q.prepare(q,SocoSDK.store,labels(q.layer),project().analyses)
  const field=f=>f?f.feature_id.split('.').at(-1).replaceAll('_',' ')+(f.unit?' ('+f.unit+')':''):''
  const id=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  function save(list){
    const ctx=project()
    ctx.questions=Q.validate(list)
    if(ctx.project)ctx.project.questions=ctx.questions
    ProjectState.changed(false)
    if(ctx===BehaviorWorkbench.original){
      try{localStorage.setItem(demoKey,JSON.stringify(list));return 'Saved in this browser.'}catch{}
    }
    return 'Updated in this workspace. Save the project folder or ZIP to keep your changes.'
  }
  function edit(existing,done,source){
    player.pause()
    const reports=SavedViews.list('comparison').filter(a=>a.conditions.length>=2&&a.clips?.length)
    const recs=SocoSDK.store.metadata.recordings.map(r=>[r.recording_id,r.name||r.recording_id])
    const layers=Object.keys(Demo.layers).filter(k=>labels(k)?.length)
    const q=existing?structuredClone(existing):{id:id(),title:'',behavior:'',layer:source?.layer||state.layer,analysis_id:source?.analysis_id,mappings:[]}
    const included=q.recordings?.slice()||recs.slice(0,2).map(r=>r[0])
    const choices=[...(recs.length>1?[['set','Complete recordings']]:[]),['split','First vs last half'],
      ...reports.map((r,i)=>['r'+i,r.title+' / '+r.layer])]
    const ref=reports.findIndex(r=>r.analysis_id===q.analysis_id)
    const mode=ref>=0?'r'+ref:q.split_recording?'split':choices[0][0]
    const node=dialog(existing?'Annotate clusters':'New research question',`<form class="q-form">
      <label>Research question<input name="title" required maxlength="220" value="${h(q.title)}" placeholder="Research question"></label>
      <div class="q-fields">
        <label>Behavior<input name="behavior" required maxlength="100" value="${h(q.behavior)}" placeholder="Behavior name"></label>
        ${picker('q-source','Condition intervals',choices,mode)}
        ${picker('q-layer','Layer',layers,q.layer)}
        ${picker('q-split','Recording',recs,q.split_recording||recs[0][0])}
        <div class="q-field"></div>
      </div>
      <div data-recordings class="q-fields"></div>
      <label>Definition<textarea name="criterion" rows="2" placeholder="Criterion for including a state">${h(q.criterion)}</textarea></label>
      <div class="q-definitions"><strong>Cluster annotation</strong><p data-profile-hint></p></div>
      <div class="q-models"></div>
      <label>Analyst note<textarea name="note" rows="2" placeholder="What does the evidence support?">${h(q.note)}</textarea></label>
      <div class="q-submit">${existing?'<button type="button" class="light" data-delete>Delete question</button>':''}
        <span>Save the project to keep annotations with the data.</span>
        <button class="action" type="submit">${existing?'Apply changes':'Create question'}</button></div></form>`)
    const one=s=>node.querySelector(s)
    const form=one('.q-form')
    const val=s=>one('#q-'+s).value
    let dataset
    function capture(){
      if(!dataset)return
      q.mappings=[]
      for(const box of node.querySelectorAll('.q-model')){
        const m=dataset.methods[+box.dataset.index]
        const states=[...box.querySelectorAll('input:checked')].map(input=>m.states[+input.value])
        if(states.length)q.mappings.push({run_id:m.id,states,confidence:box.querySelector('select').value,note:box.querySelector('textarea').value.trim()})
      }
    }
    function definitions(){
      const fieldId=one('#q-feature')?.value
      one('[data-profile-hint]').textContent=fieldId?'State means in the question scope':'Observed time (s) in the question scope'
      const palette=Charts.palette(q.layer+(Demo.real?'-recorded':''))
      one('.q-models').innerHTML=dataset.methods.map((m,i)=>{
        const mapping=q.mappings.find(v=>v.run_id===m.id)
        const rows=Q.profile(dataset,m,fieldId)
        return `<section class="q-model" data-index="${i}">
          <div><strong title="${h(m.id)}">${h(m.name)}</strong>
          ${picker('confidence-'+i,'Confidence',Q.confidence,mapping?.confidence||'Tentative')}</div>
          <div><div class="q-checks">${rows.map(({id,time,mean},j)=>
            '<label title="'+h(fmt(time)+' s observed')+'"><input type="checkbox" value="'+j+'" '+(mapping?.states.includes(id)?'checked':'')+'><i style="background:'+palette[labels(q.layer).indexOf(id)%palette.length]+'"></i>'+h(id)+'<span>'+(mean==null?fmt(time)+' s':fmt(mean))+'</span></label>').join('')}</div>
          <textarea rows="2" aria-label="${h(m.name)} interpretation" placeholder="Evidence or limits of this mapping">${h(mapping?.note)}</textarea></div>
        </section>`
      }).join('')
    }
    function recordingFields(){
      const section=one('[data-recordings]')
      section.hidden=val('source')!=='set'
      if(section.hidden)return
      section.innerHTML=included.map((record,i)=>'<div class="study-flow">'+picker('q-rec-'+i,'Condition '+(i+1),recs,record)+
        (included.length>2?'<button type="button" class="light" data-drop="'+i+'">Remove</button>':'')+'</div>').join('')+
        (included.length<recs.length?'<button type="button" class="light" data-add-recording>+ Recording</button>':'')
      const update=()=>{capture();configure()}
      for(const [i,select] of [...section.querySelectorAll('select')].entries()){
        select.onchange=()=>{included[i]=select.value;update()}
      }
      for(const b of section.querySelectorAll('[data-drop]'))b.onclick=()=>{included.splice(+b.dataset.drop,1);update()}
      const add=section.querySelector('[data-add-recording]')
      if(add)add.onclick=()=>{included.push(recs.find(([id])=>!included.includes(id))[0]);update()}
    }
    function configure(){
      const mode=val('source')
      const report=mode.startsWith('r')?reports[+mode.slice(1)]:null
      one('#q-layer').parentElement.hidden=!!report
      one('#q-split').parentElement.hidden=mode!=='split'
      recordingFields()
      const before=q.layer
      q.layer=report?.layer||val('layer')
      if(before!==q.layer)q.mappings=[]
      delete q.analysis_id
      delete q.recordings
      delete q.split_recording
      if(report)q.analysis_id=report.analysis_id
      else if(mode==='set')q.recordings=included.slice()
      else q.split_recording=val('split')
      try{
        if(q.recordings&&new Set(included).size!==included.length)throw Error('Choose a different recording for each condition.')
        dataset=data(q)
        alert(node,'')
        const fields=dataset.fields.map(f=>[f.feature_id,field(f)])
        one('.q-field').innerHTML=fields.length?picker('q-feature','Profile measurement',[['','None'],...fields],q.feature):''
        if(fields.length)one('#q-feature').onchange=()=>{capture();definitions()}
        definitions()
      }catch(e){
        dataset=null
        one('.q-models').replaceChildren()
        one('.q-field').replaceChildren()
        alert(node,e)
      }
    }
    for(const name of ['source','layer','split'])one('#q-'+name).onchange=()=>{capture();configure()}
    one('.q-models').onchange=e=>{
      if(existing&&e.target.type==='checkbox')one('.q-submit span').textContent='Check the definition and interpretation after changing states.'
    }
    configure()
    form.onsubmit=e=>{
      e.preventDefault()
      try{
        if(!dataset)return
        capture()
        if(!q.mappings.length)throw Error('Choose a state in at least one method.')
        for(const name of ['title','behavior','criterion','note'])q[name]=form.elements.namedItem(name).value.trim()
        q.feature=one('#q-feature')?.value||''
        Q.validate([q])
        const result=Q.compare(q,dataset)
        if(!result.methods.some(m=>m.groups?.every(g=>g.exposure>0)))throw Error('All conditions need shared observation time. Check the layer, recordings and mapped methods.')
        const list=existing?questions().map(x=>x.id===q.id?q:x):[...questions(),q]
        const message=save(list)
        node.close()
        done(q,message)
      }catch(e){alert(node,e)}
    }
    if(existing)one('[data-delete]').onclick=()=>{
      if(!window.confirm('Delete this question and its cluster annotations from the workspace?'))return
      const message=save(questions().filter(x=>x.id!==q.id))
      node.close()
      done(null,message)
    }
  }
  return {example,project,questions,labels,data,field,edit}
})()

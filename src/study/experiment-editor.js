const ExperimentEditor=(()=>{
  const {h,picker,option,dialog,alert}=StudyUI
  const A=QuestionAnnotations,X=AnalysisContext
  const storage='behaviall.analysis-context.1.'+Recording.id
  const measures={time_share:'Time share (%)',bout_rate:'Bouts per minute',mean_duration:'Mean bout (s)'}
  const aggregations={unit_mean:'Unit means',paired_group_mean:'Paired units',pooled_time:'Pooled time (descriptive)'}
  const id=()=>ProjectMemos.id()
  function context(){
    const p=A.project()
    if(!p.analysisContext&&p===BehaviorWorkbench.original){
      try{p.analysisContext=X.validate(JSON.parse(localStorage.getItem(storage)))}catch{}
    }
    return p.analysisContext??=X.empty()
  }
  function persist(ctx){
    const p=A.project()
    p.analysisContext=X.validate(ctx)
    if(p.project)p.project.analysis_context=p.analysisContext
    ProjectState.changed(false)
    if(p===BehaviorWorkbench.original){
      try{localStorage.setItem(storage,JSON.stringify(ctx))}catch{}
    }
  }
  const caption=v=>(v.name||v.id)+' / v'+v.revision
  const available=()=>Object.keys(Demo.layers).filter(k=>A.labels(k)?.length&&SocoSDK.store.metadata.sets[k]?.length)
  function methods(layer){
    const states=ExperimentView.states(layer)
    return SocoSDK.store.metadata.runs.map(m=>({...m,states:states.get(m.run_id)})).filter(m=>m.states?.length)
  }
  function definitions(annotations){
    const entries=new Map(annotations.map(a=>[X.key(a),a]))
    const signature=a=>JSON.stringify([a.name||a.behavior,a.layer,a.criterion||'',a.feature||'',a.mappings])
    const seen=new Set(annotations.map(signature))
    for(const q of A.questions()){
      const key=signature(q)
      if(seen.has(key))continue
      entries.set('q:'+q.id,q)
      seen.add(key)
    }
    return entries
  }
  function definitionChoices(entries){
    const names=new Map(SocoSDK.store.metadata.runs.map(m=>[m.run_id,m.name||m.run_id]))
    const rows=Array.from(entries,([key,a])=>{
      const name=a.revision?a.name+' (v'+a.revision+')':a.behavior
      const label=[name,a.criterion?.trim()].filter(Boolean).join(' - ')
      return {key,a,label}
    })
    return rows.map(({key,a,label})=>{
      if(a.criterion?.trim()&&!rows.some(r=>r.key!==key&&r.label===label))return [key,label]
      const states=a.mappings.map(m=>(names.get(m.run_id)||m.run_id)+' '+m.states.join(' + ')).join(', ')
      return [key,label+' - '+(states||a.layer)]
    })
  }
  function edit(existing,done,report){
    const sources=SavedViews.list('comparison').filter(r=>r.clips?.length)
    const sourceIndex=sources.indexOf(report)
    player.pause()
    const ctx=structuredClone(context()),{condition_sets:sets,annotations}=ctx
    const {recordings,sets:tracks}=SocoSDK.store.metadata
    const layers=available()
    const entries=definitions(annotations)
    const choices=definitionChoices(entries)
    const node=dialog(existing?'Revise comparison':'New condition comparison',`<form class="q-form experiment-form">
      <label>Research question<input name="question" required maxlength="240" value="${h(existing?.title)}"></label>
      <div class="study-flow">${picker('exp-set','Condition set',[['','New set'],...sets.map(v=>[X.key(v),caption(v)]),...sources.map((v,i)=>['source'+i,'Report / '+v.title])],existing?X.key(existing.condition_ref):sourceIndex<0?'':'source'+sourceIndex)}
        <label>Set name<input name="setname" required placeholder="Condition set name"></label>
        <button class="light" type="button" data-add-condition>+ Condition</button></div>
      <div data-conditions></div>
      <p>Leave both times blank for a full recording. Use one unit ID per independent subject or group. Reuse it for repeated measures. Without IDs, tests use recordings.</p>
      ${picker('exp-annotation','Behavior definition',[['','New definition'],...choices],existing?X.key(existing.annotation_ref):'')}
      <div class="study-flow">${picker('exp-layer','Layer',layers,state.layer)}
        <label>Behavior<input name="behavior" required></label></div>
      <label>Definition<textarea name="criterion" rows="2" placeholder="Criterion for including a state"></textarea></label>
      <div data-feature></div>
      <div data-mappings></div>
      <div class="study-flow">${picker('exp-measure','Measure',Object.entries(measures),existing?.measure)}
      ${picker('exp-aggregation','Aggregation',Object.entries(aggregations),existing?.aggregation)}</div>
      <div class="q-submit"><span>New revisions preserve earlier reports. Save the project to keep changes.</span>
      <button type="submit" class="action">${existing?'Save new comparison':'Create comparison'}</button></div></form>`)
    const one=s=>node.querySelector(s),all=(n,s)=>[...n.querySelectorAll(s)]
    const form=one('form'),fields=form.elements
    const val=k=>one('#exp-'+k).value
    const layer=()=>val('layer')
    let base,definition,models
    function targets(row,member){
      const ep=+row.querySelector('[data-rec]').value
      const ids=[...new Set([...tracks[layer()].keys()].map(index=>SocoSDK.store.entity(ep,layer(),index)).filter(Boolean))]
      const selected=member?.entity_id||''
      const keep=ids.includes(selected)?selected:''
      if(selected&&!keep)row.dataset.unavailable=selected
      else delete row.dataset.unavailable
      row.querySelector('[data-entity]').innerHTML=(row.dataset.unavailable?option('-','Choose subject','-'):'')+option('','All subjects',row.dataset.unavailable?null:keep)+ids.map(s=>option(s,StudyUI.subject(recordings[ep].recording_id,layer(),s),keep)).join('')
    }
    function member(box,m={}){
      const ep=m.recording_id?recordings.findIndex(r=>r.recording_id===m.recording_id):0
      const row=document.createElement('div')
      row.className='exp-member'
      row.innerHTML=`<label>Recording<select data-rec required>${ep<0?option('','Missing recording',''):''}${recordings.map((r,i)=>option(i,r.name||r.recording_id,ep)).join('')}</select></label>
        <label>Subject<select data-entity></select></label>
        <label>Start (s)<input type="number" min="0" step="any" value="${h(m.start_s)}" data-start></label>
        <label>End (s)<input type="number" min="0" step="any" value="${h(m.end_s)}" data-end></label>
        <label>Unit ID<input data-unit value="${h(m.group_id)}"></label>
        <button class="light" type="button" aria-label="Remove recording">Remove</button>`
      box.append(row)
      targets(row,m)
      row.querySelector('[data-rec]').onchange=()=>targets(row)
      row.querySelector('[data-entity]').onchange=()=>{delete row.dataset.unavailable}
      row.querySelector('button').onclick=()=>row.remove()
    }
    function condition(c={}){
      const box=document.createElement('fieldset')
      box.dataset.condition=c.id||id()
      const used=new Set(all(one('[data-conditions]'),'[data-name]').map(input=>input.value.trim()))
      let n=1
      while(used.has('Condition '+n))n++
      box.innerHTML=`<div class="study-flow"><label>Condition name<input required data-name value="${h(c.name??('Condition '+n))}"></label>
        <button type="button" class="light" data-member>+ Recording or interval</button>
        <button type="button" class="light" data-delete>Remove condition</button></div>`
      for(const m of c.members||[{}])member(box,m)
      box.querySelector('[data-member]').onclick=()=>member(box)
      box.querySelector('[data-delete]').onclick=()=>box.remove()
      one('[data-conditions]').append(box)
    }
    function conditions(){
      base=sets.find(x=>X.key(x)===val('set'))
      const source=val('set').startsWith('source')?sources[+val('set').slice(6)]:null
      fields.setname.value=base?.name||base?.id||source?.title||''
      one('[data-conditions]').replaceChildren()
      const restricted=base?.conditions.flatMap(c=>c.members).find(m=>m.layer)?.layer
      if(source||restricted){
        one('#exp-layer').value=source?.layer||restricted
        mappings()
      }
      for(const c of base?.conditions||(source?X.fromReport(source):[{},{}]))condition(c)
    }
    function mappings(){
      models=methods(layer())
      const same=definition?.layer===layer()
      const features=SocoSDK.store.metadata.features[layer()].filter(f=>!['embedding_x','embedding_y','duration_s'].includes(f.feature_id))
      const selected=same?definition.feature:''
      const fields=features.map(f=>[f.feature_id,A.field(f)])
      if(selected&&!fields.some(([key])=>key===selected))fields.push([selected,selected+' (unavailable)'])
      one('[data-feature]').innerHTML=fields.length?picker('exp-feature','Profile measurement',[['','None'],...fields],selected):''
      one('[data-mappings]').innerHTML=models.map((m,i)=>{
        const prior=same?definition.mappings.find(v=>v.run_id===m.run_id):null
        return `<div class="study-flow exp-model" data-method="${i}"><b>${h(m.name||m.run_id)}</b>
          ${m.states.map((name,k)=>`<label><input type="checkbox" value="${k}" ${prior?.states.includes(name)?'checked':''}>${h(name)}</label>`).join('')}
          ${picker('exp-confidence-'+i,'Confidence',BehaviorQuestions.confidence,prior?.confidence||'Tentative')}</div>`
      }).join('')
      for(const row of all(node,'.exp-member'))targets(row,{entity_id:row.dataset.unavailable||row.querySelector('[data-entity]').value})
    }
    function behavior(){
      definition=entries.get(val('annotation'))
      fields.behavior.value=definition?.name||definition?.behavior||''
      fields.criterion.value=definition?.criterion||''
      if(definition&&layers.includes(definition.layer))one('#exp-layer').value=definition.layer
      mappings()
    }
    one('#exp-set').onchange=conditions
    one('#exp-annotation').onchange=behavior
    one('#exp-layer').onchange=mappings
    one('[data-add-condition]').onclick=()=>condition()
    conditions()
    behavior()
    form.onsubmit=e=>{
      e.preventDefault()
      try{
        const conditions=all(form,'fieldset').map(box=>({
          id:box.dataset.condition,name:box.querySelector('[data-name]').value.trim(),members:all(box,'.exp-member').map(row=>{
            const read=k=>row.querySelector('[data-'+k+']').value.trim()
            if(row.dataset.unavailable)throw Error('Subject '+row.dataset.unavailable+' is missing from this layer. Select a subject or recording.')
            const rec=recordings[+read('rec')]
            const m={recording_id:rec.recording_id}
            if(read('entity'))Object.assign(m,{layer:layer(),entity_id:read('entity')})
            if(read('unit'))m.group_id=read('unit')
            if(read('start')||read('end')){
              if(!read('start')||!read('end')||+read('end')>rec.duration_us/1e6)throw Error('Enter both times inside the recording.')
              Object.assign(m,{start_s:+read('start'),end_s:+read('end')})
            }
            return m
          })
        }))
        const mappings=all(form,'[data-method]').map((box,i)=>{
          const m=models[i]
          const prior=definition?.layer===layer()?definition.mappings.find(v=>v.run_id===m.run_id):null
          const states=all(box,'input:checked').map(o=>m.states[+o.value])
          const confidence=val('confidence-'+i)
          if(prior&&prior.states.length===states.length&&states.every(v=>prior.states.includes(v))&&(prior.confidence||'Tentative')===confidence)return prior
          return {run_id:m.run_id,states,confidence,...(prior?.note?{note:prior.note}:{})}
        }).filter(m=>m.states.length)
        const updated=structuredClone(ctx)
        const name=fields.setname.value.trim()
        const set=X.next(updated.condition_sets,base,{...(name===base?.id&&!base.name?{}:{name}),conditions})
        const criterion=fields.criterion.value.trim()
        const feature=one('#exp-feature')?.value
        const a=X.next(updated.annotations,annotations.includes(definition)?definition:null,{name:fields.behavior.value.trim(),layer:layer(),...(feature?{feature}:{}),...(criterion||definition?.criterion!=null?{criterion}:{}),mappings})
        const q={question_id:id(),title:fields.question.value.trim(),condition_ref:X.ref(set),annotation_ref:X.ref(a),measure:val('measure'),aggregation:val('aggregation')}
        if(existing?.contrast?.every(id=>conditions.some(c=>c.id===id)))q.contrast=existing.contrast
        else if(conditions.length===2)q.contrast=conditions.map(c=>c.id)
        updated.questions.push(q)
        X.validate(updated)
        A.data({...a,set})
        persist(updated)
        node.close()
        done(q)
      }catch(err){alert(node,err)}
    }
  }
  function quick(controls,work,apply){
    const ctx=context(),options=[]
    for(const set of ctx.condition_sets)for(const [i,a] of set.conditions.entries())for(const b of set.conditions.slice(i+1))options.push({set,a,b})
    if(!options.length)return
    const row=document.createElement('div')
    row.className='study-flow'
    row.innerHTML=picker('quick-conditions','Project contrast',options.map(({set,a,b},i)=>[i,caption(set)+' / '+a.name+' vs '+b.name]),0)+'<button class="light">Use in Quick analysis</button><span role="alert"></span>'
    controls.hidden=false
    controls.append(row)
    row.querySelector('button').onclick=()=>{
      try{
        const {a,b}=options[+row.querySelector('select').value]
        const rows=[a,b].flatMap((v,i)=>v.members.map((m,j)=>({segment_id:i+'-'+j,recording_id:m.recording_id,start_s:String(m.start_s??0),end_s:String(m.end_s??(work.data.lengths.get(m.recording_id)/1e6)),condition:i?'B':'A',condition_name:v.name,group_id:m.group_id||'',layer:m.layer||'',entity_id:m.entity_id||''})))
        apply(Contrast.validate(rows,work.data))
      }catch(err){row.querySelector('[role=alert]').textContent=err.message}
    }
  }
  return {context,caption,measures,aggregations,edit,quick}
})()

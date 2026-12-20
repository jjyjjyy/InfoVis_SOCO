const QuestionView=(()=>{
  const {h,picker,fmt,option,csv}=StudyUI
  const A=QuestionAnnotations,X=ExperimentView,E=ExperimentEditor,C=QuestionCharts
  function overview(host,open,installed){
    const list=X.entries()
    host.innerHTML=`<div class="overview-head"><div><h2>Research questions</h2></div>
      <button class="action" data-new-question>New question</button></div>
      <div class="q-list">${list.map((q,i)=>
        `<button data-${q.question_id?'exp':'question'}="${i}"><span><strong>${h(q.title)}</strong><small>${h(q.layer)} / ${h(q.behavior)}</small></span><b>${installed?'Open':'View module'}</b></button>`
      ).join('')||'<p>No annotated behaviors</p>'}</div>`
    host.querySelector('[data-new-question]').onclick=()=>E.edit(null,q=>{overview(host,open,installed);open(q)})
    for(const [i,b] of host.querySelectorAll('.q-list button').entries())b.onclick=()=>open(list[i])
  }
  function download(q,d,out){
    const header=['question','behavior','layer','recording_id','run_id','model','states','confidence','condition_id','condition',
      'observed_s','behavior_s','fraction','bouts','bouts_per_min','mean_s','median_s','max_s','overall_mean','behavior_mean',
      'measurement','unit','model_note','interpretation','measure','weighting','n_units','display_value','contrast_from','contrast_to',
      'from_value','to_value','change','condition_revision','annotation_revision','source']
    const keys=['exposure','time','share','n','rate','average','median','longest','baseline','feature']
    const values=new Map(out.rows.map(r=>[r.method.id,r]))
    const rows=({rec,methods})=>methods.filter(m=>m.active).flatMap(m=>m.groups.map((g,i)=>{
      const selected=values.get(m.id)
      const col=selected.sample?.columns[i]
      const condition=d.conditions[i]
      const pair=out.pair&&!rec
      return [q.title,q.behavior,q.layer,rec,m.id,m.name,m.mapping.states.join(' + '),m.mapping.confidence,condition.id,condition.name,
        ...keys.map(k=>g[k]),d.field?.feature_id,d.field?.unit,m.mapping.note,q.note,out.key,rec?'recording':out.aggregation,
        rec?'':col?.points.length,rec?'':selected.values[out.sides.indexOf(i)],
        ...(pair?[...out.conditions.map(c=>c.id),...selected.values,selected.delta]:['','','','','']),
        q.condition_ref?.revision,q.annotation_ref?.revision,'exploratory']
    }))
    const recordings=q.question_id?[]:BehaviorQuestions.byRecording(d)
    csv(q.question_id||'behavior-by-method',header,[...rows(d),...recordings.flatMap(rows)])
  }
  function render(host,c,reports,changed,signal,linked){
    const one=s=>host.querySelector(s)
    const list=X.entries(),s=c.settings
    const q=X.current(list,s)
    const custom=!!q?.question_id
    const open=(entry,message)=>{
      player.pause()
      const same=q&&entry&&X.id(q)===X.id(entry)&&custom===!!entry.question_id
      c.settings=entry?{...(same?s:{interval:s.interval,method:s.method,run:s.run}),...X.identity(entry)}:{}
      changed()
      if(message){const note=document.querySelector('.q-feedback');if(note)note.textContent=message}
    }
    const duplicate=t=>list.some(x=>x!==t&&x.title===t.title)
    const caption=t=>!duplicate(t)?t.title:t.title+' / '+(t.set?E.caption(t.set)+' / annotation v'+t.annotation_ref.revision:t.behavior)+' / '+X.id(t)
    const {metric,aggregation}=q?X.plan(q,s):{}
    host.innerHTML=`<div class="saved-picker q-picker">
      ${q?`<label>Question<span class="question-choice"><span aria-hidden="true">${h(caption(q))}</span><select id="${custom?'exp-question':'research-question'}" aria-label="Question">${list.map(r=>option(X.id(r),caption(r),q===r?X.id(r):null)).join('')}</select></span></label>`:'<strong>Research questions</strong>'}
      ${reports.length?'<button class="light" data-reports>Saved reports</button>':''}</div>
      <div class="q-feedback" role="status"></div>
      <div class="q-head q-bar"><div><h2>${h(q?.behavior||'Define a behavior across models')}</h2></div>
      ${q?picker(custom?'exp-metric':'q-metric','Measure',Object.entries(custom?X.names:C.metrics),metric):''}
      ${q?'<button class="light" '+(custom?'data-revise>Revise':'data-annotate>Annotate clusters')+'</button>':''}
      <button class="light" data-new-question>New question</button></div>
      <div class="q-body" ${custom?'data-experiment':''}></div>`
    if(reports.length)one('[data-reports]').onclick=()=>{
      player.pause()
      const source=reports.find(a=>a.analysis_id===q?.analysis_id)
      const related=source?.question_id&&reports.find(a=>a.question_id===source.question_id&&a.run_id===s.run)
      c.settings={analysis_id:(related||source||reports[0]).analysis_id,returnTo:structuredClone(s)}
      changed()
    }
    one('[data-new-question]').onclick=()=>E.edit(null,open)
    if(!q){one('.q-body').textContent='No behavior defined';return}
    Object.assign(s,X.identity(q),{measure:metric,aggregation})
    one('.question-choice select').onchange=e=>open(list[e.target.selectedIndex])
    if(custom)one('[data-revise]').onclick=()=>E.edit(q,open)
    else one('[data-annotate]').onclick=()=>A.edit(q,open)
    let d
    try{d=X.compute(q)}catch(e){one('.q-body').textContent=e.message;return}
    const available=d.methods.filter(m=>m.active)
    if(!available.length){one('.q-body').textContent='No annotated states match this project. Review the model and state assignments.';return}
    const conditions=d.conditions
    let model=available.find(m=>m.id===(custom?s.method:s.run))||available[0]
    let out
    const options=conditions.map(v=>[v.id,v.name])
    const sides=X.contrast(q,s,conditions)
    s.contrast=sides.map(i=>conditions[i].id)
    const details=q.set?.conditions.map(v=>'<dt>'+h(v.name)+'</dt><dd>'+v.members.map(m=>h([StudyUI.recordingName(m.recording_id),StudyUI.subject(m.recording_id,m.layer,m.entity_id),m.start_s==null?'Full recording':m.start_s+' - '+m.end_s+' s',m.group_id].filter(Boolean).join(' / '))).join('<br>')+'</dd>').join('')
    one('.q-body').innerHTML=`<section class="q-outcome">
      <div class="q-bar q-source"><strong>Exploratory comparison</strong>${picker('exp-weight','Sample',Object.entries(E.aggregations),s.aggregation)}</div>
      <div class="q-compare"></div>
      <div class="q-meta"><span data-change></span><button class="light" data-q-export data-exp-download>CSV</button></div>
      <details class="q-filters"><summary>Comparison settings</summary><div class="study-flow">
        ${picker('exp-from','From',[['','All conditions'],...options],s.contrast[0]||'')}${picker('exp-to','To',options,s.contrast[1]||conditions[1].id)}</div>
        ${details?'<dl>'+details+'</dl>':''}</details>
      ${d.absent.map(m=>'<small>'+h(m.run_id)+' / Missing run</small>').join('')}
      ${d.excluded||d.missing.length?'<small class="pr-warn">'+fmt(d.excluded)+' s excluded / '+d.missing.length+' unmatched members</small>':''}
      <section class="q-tests"></section></section>
      <section class="q-block q-full"></section>
      ${q.note||d.source?.note?`<details class="q-notes"><summary>Analyst notes</summary>
        ${q.note?'<p>'+h(q.note)+'</p>':''}${d.source?.note?'<small>Source report / '+h(d.source.note)+'</small>':''}</details>`:''}`
    function mark(node,m,i){
      const condition=conditions[i]
      const base=custom?{analysis_id:q.question_id,question_id:q.question_id,annotation_ref:q.annotation_ref,condition_ref:q.condition_ref,run_id:m.id}:
        {analysis_id:q.id,study:q.id,run_id:m.id,states:m.mapping.states}
      const target={...base,measure:s.measure,aggregation:s.aggregation,conditions:out.conditions.map(v=>v.id)}
      if(condition)target.condition_id=condition.id
      node.dataset.resultLabel=[q.title,m.name,C.metrics[out.key],condition?.name].filter(Boolean).join(' / ')
      node.dataset.resultAnchor=JSON.stringify(target)
      if(custom){
        const reference={analysis_id:q.question_id,question_id:q.question_id,run_id:m.id,condition_ref:q.condition_ref,annotation_ref:q.annotation_ref,measure:s.measure,aggregation:s.aggregation,conditions:target.conditions}
        const cell={...base,condition_id:condition?.id,measure:s.measure,aggregation:s.aggregation}
        node.dataset.previousAnchor=JSON.stringify(condition?cell:reference)
      }else if(!condition&&s.aggregation==='unit_mean'){
        node.dataset.previousAnchor=JSON.stringify({analysis_id:q.id,study:q.id,run_id:m.id,measure:s.measure,states:m.mapping.states})
      }
    }
    const review=ConditionReview.mount(one('.q-full'),q,d,s,signal,linked,mark,one('.q-feedback'))
    function choose(next,side){
      if(!next)return
      if(model===next){if(side!=null)review.selectSide(side);return}
      model=next
      draw(true,side)
    }
    function contrast(from,to){
      s.contrast=from==null?[]:[conditions[from].id,conditions[to].id]
      draw()
    }
    function draw(replay=false,side){
      s.run=s.method=model.id
      out=X.outcome(q,s,d)
      one('[data-change]').textContent=C.scope(out)
      one('#exp-from').value=s.contrast[0]||''
      one('#exp-to').value=s.contrast[1]||conditions[1].id
      one('#exp-to').disabled=!s.contrast.length
      one('.q-compare').innerHTML=C.methodRows(out,model.index)
      for(const el of host.querySelectorAll('.q-run-button'))mark(el,available.find(m=>m.index===+el.dataset.method))
      ConditionInference.render(one('.q-tests'),d,out,model,X.id(q),{contrast,locate:review.locate,changeSample})
      if(replay)review.showModel(model,side)
      else for(const el of host.querySelectorAll('.exp-bar'))mark(el,model,+el.dataset.side)
      Memos.refresh()
    }
    function changeSample(mode){s.aggregation=mode;one('#exp-weight').value=mode;draw()}
    one('.q-compare').onclick=e=>{
      const b=e.target.closest('[data-method]')
      const cell=e.target.closest('[data-side]')
      if(b)choose(available.find(m=>m.index===+b.dataset.method),cell?+cell.dataset.side:null)
    }
    one(custom?'#exp-metric':'#q-metric').onchange=e=>{s.measure=e.target.value;draw()}
    one('#exp-weight').onchange=e=>changeSample(e.target.value)
    one('#exp-from').onchange=one('#exp-to').onchange=e=>{
      const from=one('#exp-from'),to=one('#exp-to')
      if(from.value===to.value)(e.target===from?to:from).value=conditions.find(v=>v.id!==e.target.value).id
      contrast(from.value?from.selectedIndex-1:null,to.selectedIndex)
    }
    one('[data-q-export]').onclick=()=>download(q,d,out)
    draw(true,s.interval?undefined:s.side)
    return review.sync
  }
  return {overview,render}
})()

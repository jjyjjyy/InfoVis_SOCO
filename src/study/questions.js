const QuestionView=(()=>{
  const {h,picker,fmt,option,csv,seconds}=StudyUI
  const A=QuestionAnnotations,Q=BehaviorQuestions,C=QuestionCharts
  const cache=new WeakMap()
  function result(q){
    const old=cache.get(q)
    if(old?.store===SocoSDK.store)return old.data
    const data=Q.compare(q,A.data(q))
    cache.set(q,{store:SocoSDK.store,data})
    return data
  }
  function overview(host,open,installed){
    const list=A.questions()
    host.innerHTML=`<div class="overview-head"><div><h2>Research questions</h2></div>
      <button class="action" data-new-question>New question</button></div>
      <div class="q-list">${list.map((q,i)=>
        `<button data-question="${i}"><span><strong>${h(q.title)}</strong><small>${h(q.layer)} / ${h(q.behavior)}</small></span><b>${installed?'Open':'View module'}</b></button>`
      ).join('')||(ExperimentEditor.context().questions.length?'':'<p>No annotated behaviors</p>')}</div>`
    ExperimentView.overview(host,open,installed)
    host.querySelector('[data-new-question]').onclick=()=>ExperimentEditor.edit(null,(q,message)=>{
      overview(host,open,installed)
      open(q,message)
    })
    for(const b of host.querySelectorAll('[data-question]'))b.onclick=()=>open(list[+b.dataset.question])
  }
  function download(q,data,pairs){
    const keys=['exposure','time','share','n','rate','average','median','longest','baseline','feature']
    const header=['question','behavior','layer','recording_id','run_id','model','states','confidence','condition','observed_s','behavior_s','fraction','bouts','bouts_per_min','mean_s','median_s','max_s','overall_mean','behavior_mean','measurement','unit','model_note','interpretation']
    const rows=({rec,methods})=>methods.filter(m=>m.active).flatMap(m=>m.groups.map((g,i)=>[
      q.title,q.behavior,q.layer,rec||'',m.id,m.name,m.mapping.states.join(' + '),m.mapping.confidence,data.conditions[i].name,
      ...keys.map(k=>g[k]),data.field?.feature_id,data.field?.unit,m.mapping.note,q.note
    ]))
    csv('behavior-by-method',header,[...rows(data),...pairs.flatMap(rows)])
  }
  function render(host,c,reports,changed,signal,linked){
    const one=s=>host.querySelector(s)
    const questions=A.questions()
    const settings=c.settings||{}
    const q=questions.find(r=>r.id===settings.study)||questions[0]
    let key=Object.hasOwn(C.metrics,settings.measure)?settings.measure:'share'
    const scope=item=>JSON.stringify([item.layer,item.analysis_id,item.recordings,item.split_recording])
    const select=(entry,message)=>{
      player.pause()
      const keep=q&&entry&&scope(entry)===scope(q)
      c.settings=entry?{...(keep?settings:{}),study:entry.id}:{}
      changed()
      const note=one('.q-feedback')
      if(note&&message)note.textContent=message
    }
    host.innerHTML=`<div class="saved-picker q-picker">
      ${q?`<label>Question<span class="question-choice"><span aria-hidden="true">${h(q.title)}</span><select id="research-question" aria-label="Question">${questions.map(r=>option(r.id,r.title,q.id)).join('')}</select></span></label>`:'<strong>Research questions</strong>'}
      ${reports.length?'<button class="light" data-reports>Saved reports</button>':''}</div>
      <div class="q-feedback" role="status"></div>
      <div class="q-head q-bar"><div><h2>${h(q?.behavior||'Define a behavior across models')}</h2></div>
      ${q?picker('q-metric','Measure',Object.entries(C.metrics),key):''}
      ${q?'<button class="light" data-annotate>Annotate clusters</button>':''}
      <button class="light" data-new-question>New question</button></div>
      <div class="q-body"></div>`
    const experiments=ExperimentEditor.context().questions
    if(experiments.length){
      const fromProject=document.createElement('button')
      fromProject.className='light'
      fromProject.textContent='Project comparisons ('+experiments.length+')'
      fromProject.onclick=()=>{c.settings={experiment:experiments.at(-1).question_id};changed()}
      one('.q-picker').append(fromProject)
    }
    if(reports.length)one('[data-reports]').onclick=()=>{
      player.pause()
      c.settings={analysis_id:reports.find(a=>a.analysis_id===q?.analysis_id)?.analysis_id||reports[0].analysis_id}
      changed()
    }
    one('[data-new-question]').onclick=()=>ExperimentEditor.edit(null,item=>{c.settings={experiment:item.question_id};changed()})
    if(!q){
      one('.q-body').textContent='No behavior defined'
      return ()=>{}
    }
    one('#research-question').onchange=e=>select(questions.find(q=>q.id===e.target.value))
    one('[data-annotate]').onclick=()=>A.edit(q,select)
    let data
    try{data=result(q)}catch(e){one('.q-body').textContent=e.message;return ()=>{}}
    const available=data.methods.filter(m=>m.active)
    if(!available.length){
      one('.q-body').textContent='No annotated states match this project. Review the model and state assignments.'
      return ()=>{}
    }
    const conditions=data.conditions
    const pairs=Q.byRecording(data)
    let model=available.find(m=>m.id===settings.run)||available[0]
    let bins=[],target=null,active=-1
    const outside=data.excluded>0?' | '+fmt(data.excluded)+' s excluded without shared labels':''
    const source=conditions.map((v,i)=>v.name+' '+fmt(model.groups[i].exposure)+' s').join(' / ')
    one('.q-body').innerHTML=`<section class="q-outcome">
      <div class="q-compare"></div>
      <div class="q-meta"><span><span data-change></span><br>${h(source+outside)}</span><button class="light" data-q-export>CSV</button></div>
      <section class="q-tests"></section>
      ${data.absent.length?'<p class="q-warning">Unavailable runs: '+h(data.absent.map(m=>m.run_id).join(', '))+'</p>':''}</section>
      <section class="q-block q-full"></section>
      ${q.note||data.source?.note?`<details class="q-notes"><summary>Analyst notes</summary>
        ${q.note?'<p>'+h(q.note)+'</p>':''}${data.source?.note?'<small>Source report / '+h(data.source.note)+'</small>':''}</details>`:''}`
    function plot(){
      const out=Q.outcomes(data,key)
      one('[data-change]').textContent=C.scope(out)
      one('.q-compare').innerHTML=C.methodRows(out,model.index)
      for(const btn of host.querySelectorAll('.q-run-button')){
        const m=available.find(x=>x.index===+btn.dataset.method)
        if(!m)continue
        btn.dataset.resultLabel=q.title+' / '+m.name+' / '+C.metrics[key]
        btn.dataset.resultAnchor=JSON.stringify({analysis_id:q.id,study:q.id,run_id:m.id,measure:key,states:m.mapping.states})
      }
      Memos.refresh()
      ConditionInference.render(one('.q-tests'),data,out,false,q.id)
    }
    function sync(){
      if(!model||signal.aborted||!target)return
      const now=Math.round(state.time*1e6)
      const bin=bins.findIndex(w=>w.ep===state.ep&&w.entity===target.entity&&w.start<=now&&w.end>now)
      if(bin===active)return
      one('[data-bin="'+active+'"]')?.removeAttribute('aria-current')
      active=bin
      one('[data-bin="'+active+'"]')?.setAttribute('aria-current','true')
    }
    function inspect(w){
      if(!w||signal.aborted)return
      target=w
      c.settings.interval={ep:w.ep,entity:w.entity,side:w.side,start:w.start,end:w.end,rec:w.rec}
      for(const el of host.querySelectorAll('[data-bin]')){
        const bin=bins[el.dataset.bin]
        el.setAttribute('aria-pressed',String(bin.ep===w.ep&&bin.entity===w.entity&&bin.side===w.side&&bin.start<w.end&&bin.end>w.start))
      }
      const linkedClip=linked({layer:q.layer,run_id:model.id,title:q.behavior},{recording_id:w.rec,entity_id:w.entity,start_s:seconds(w.start),end_s:seconds(w.end)},false)
      if(!linkedClip)one('.q-feedback').textContent='No matching recording or subject.'
      sync()
    }
    function statistics(){
      const map=model.mapping
      bins=model.groups.flatMap(group=>Q.bins(group))
      active=-1
      const saved=target||c.settings.interval
      const current=saved&&bins.find(w=>w.rec===saved.rec&&w.ep===saved.ep&&w.entity===saved.entity&&
        w.side===saved.side&&w.start<=saved.start&&w.end>saved.start)
      target=null
      one('.q-full').innerHTML=`<div class="q-bar"><h3>Recording statistics</h3><small>${h(model.name)} / ${h(q.behavior)} / ${h(map.states.join(' + '))}</small></div>
        ${C.summary(data,model)}
        <div class="q-intervals"><div class="q-bar"><strong>Time in behavior per minute</strong><small>0-100%</small></div>
          <div class="q-timeline">${C.timeline(bins,conditions)}</div>
        </div>`
      one('.q-timeline').onclick=e=>{
        const b=e.target.closest('[data-bin]')
        if(b)inspect(bins[+b.dataset.bin])
      }
      inspect(current&&saved.start<saved.end&&saved.end<=current.end?saved:current||bins[0])
    }
    function choose(index){
      const next=available.find(m=>m.index===index)
      if(!next||next===model)return
      model=next
      c.settings.run=model.id
      plot()
      statistics()
    }
    one('.q-compare').onclick=e=>{
      const b=e.target.closest('[data-method]')
      if(b)choose(+b.dataset.method)
    }
    one('#q-metric').onchange=e=>{key=e.target.value;c.settings.measure=key;plot()}
    one('[data-q-export]').onclick=()=>download(q,data,pairs)
    plot()
    queueMicrotask(()=>{if(!signal.aborted)statistics()})
    return sync
  }
  return {overview,render,result}
})()

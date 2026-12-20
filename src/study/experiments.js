const ExperimentView=(()=>{
  const X=AnalysisContext,E=ExperimentEditor,A=QuestionAnnotations,Q=BehaviorQuestions,C=QuestionCharts
  const {h,picker,fmt,csv}=StudyUI
  const fields={time_share:'share',bout_rate:'rate',mean_duration:'average'}
  const label=q=>q.title+' / '+E.caption(X.resolve(E.context().condition_sets,q.condition_ref))+' / annotation v'+q.annotation_ref.revision
  const anchor=(q,m,c,measure,aggregation)=>`data-result-anchor="${h(JSON.stringify({analysis_id:q.question_id,question_id:q.question_id,annotation_ref:q.annotation_ref,condition_ref:q.condition_ref,run_id:m.id,condition_id:c.id,measure,aggregation}))}" data-result-label="${h(q.title+' / '+m.name+' / '+c.name)}"`
  function contrastOf(q,conditions){
    return q.contrast??(conditions.length===2?conditions.map(c=>c.id):[])
  }
  function outcomes(d,s){
    const sides=contrastOf(s,d.conditions).map(id=>d.conditions.findIndex(v=>v.id===id))
    return Q.outcomes(d,fields[s.measure],sides,s.aggregation==='paired_group_mean')
  }
  function overview(host,open,installed){
    const ctx=E.context(),list=ctx.questions
    const section=document.createElement('div')
    section.className='q-list'
    section.innerHTML=list.map((q,i)=>{
      const behavior=X.resolve(ctx.annotations,q.annotation_ref)
      return `<button data-exp="${i}"><span><strong>${h(q.title)}</strong><small>${h(behavior.layer)} / ${h(behavior.name)} / ${h(E.measures[q.measure])}</small></span><b>${installed?'Open':'View module'}</b></button>`
    }).join('')
    for(const b of section.querySelectorAll('[data-exp]'))b.onclick=()=>open(list[+b.dataset.exp])
    if(list.length)host.append(section)
  }
  function data(q,ctx){
    const set=X.resolve(ctx.condition_sets,q.condition_ref)
    const a=X.resolve(ctx.annotations,q.annotation_ref)
    const configured={...a,set}
    const prepared=A.data(configured)
    const global=ExperimentView.states(a.layer)
    for(const m of prepared.methods)m.states=global.get(m.id)||m.states
    return {...Q.compare(configured,prepared),a,set}
  }
  function states(layer){
    const store=SocoSDK.store,labels=A.labels(layer)
    const {recordings,runs,sets}=store.metadata
    const ids=new Map(runs.map(r=>[r.run_id,new Set()]))
    for(const [ep] of recordings.entries())for(const index of sets[layer].keys())for(const row of store.query({ep,index,layer})){
      for(const [k,v] of Object.entries(row.states))if(v!=null)ids.get(k)?.add(labels[v])
    }
    return new Map([...ids].map(([k,v])=>[k,labels.filter(x=>v.has(x))]))
  }
  function pairs(group,k,max){
    return group.complete.length?`<details><summary>${group.complete.length} paired units / ${group.excluded} incomplete / ${group.unassigned} intervals without unit IDs</summary>
      ${group.complete.map(u=>`<div class="exp-slope"><span>${h(u.id)}</span><span>${C.value(k,u.values[0])}</span>
        <svg viewBox="0 0 130 36"><line x1="5" x2="125" y1="${31-u.values[0]/max*26}" y2="${31-u.values[1]/max*26}"></line>
        <circle cx="5" cy="${31-u.values[0]/max*26}" r="3"/><circle cx="125" cy="${31-u.values[1]/max*26}" r="3"/></svg>
        <span>${C.value(k,u.values[1])}</span></div>`).join('')}</details>`:
      `<small>No complete pairs. ${group.excluded} incomplete units / ${group.unassigned} intervals without unit IDs.</small>`
  }
  function render(host,c,reports,changed,linked){
    const one=s=>host.querySelector(s)
    const ctx=E.context(),list=ctx.questions,s=c.settings
    const q=list.find(x=>x.question_id===s.experiment)||list[0]
    const open=entry=>{player.pause();c.settings=entry?{experiment:entry.question_id}:{study:true};changed()}
    host.innerHTML=`<div class="saved-picker q-picker"><label>Question<span class="question-choice"><span aria-hidden="true">${h(q.title)}</span><select id="exp-question" aria-label="Question">${list.map(x=>StudyUI.option(x.question_id,list.some(t=>t!==x&&t.title===x.title)?label(x):x.title,q.question_id)).join('')}</select></span></label>
      <button class="light" data-revise>Revise</button><button class="light" data-create>New comparison</button></div>
      <section class="study-report" data-experiment></section>`
    one('#exp-question').onchange=e=>open(list.find(x=>x.question_id===e.target.value))
    one('[data-create]').onclick=()=>E.edit(null,open)
    one('[data-revise]').onclick=()=>E.edit(q,open)
    let d
    try{d=data(q,ctx)}catch(err){one('[data-experiment]').textContent=err.message;return}
    const {set,a,conditions,methods}=d
    const available=methods.filter(m=>m.active)
    s.experiment=q.question_id
    s.measure??=q.measure
    s.aggregation??=q.aggregation
    s.contrast??=contrastOf(q,conditions)
    const options=conditions.map(v=>[v.id,v.name])
    const details=set.conditions.map(v=>'<dt>'+h(v.name)+'</dt><dd>'+v.members.map(m=>h([StudyUI.recordingName(m.recording_id),StudyUI.subject(m.recording_id,m.layer,m.entity_id),m.start_s==null?'Full recording':m.start_s+' - '+m.end_s+' s',m.group_id].filter(Boolean).join(' / '))).join('<br>')+'</dd>').join('')
    one('[data-experiment]').innerHTML=`<section class="q-outcome">
      <div class="q-bar"><h3>${h(a.name)}</h3>${picker('exp-metric','Measure',Object.entries(E.measures),s.measure)}</div>
      <div class="q-compare"></div>
      <div class="q-meta"><span data-change></span><button class="light" data-exp-download>CSV</button></div>
      <section class="q-tests"></section>
      <details><summary>Comparison settings</summary><div class="study-flow">
        ${picker('exp-from','From',[['','All conditions'],...options],s.contrast[0]||'')}${picker('exp-to','To',options,s.contrast[1]||conditions[1].id)}
        ${picker('exp-weight','Contrast weighting',Object.entries(E.aggregations),s.aggregation)}</div>
        <p>${h(E.caption(set))} / ${fmt(d.excluded)} s excluded / ${d.missing.length} unmatched members</p><dl>${details}</dl></details>
      ${d.absent.map(m=>'<p>'+h(m.run_id)+' / Missing run</p>').join('')}
      ${d.excluded||d.missing.length?'<p class="pr-warn">'+fmt(d.excluded)+' s excluded / '+d.missing.length+' unmatched members</p>':''}</section>
      <section class="q-block"><div class="q-bar"><h3>Recording statistics</h3><small>All shared observations, pooled by condition</small></div><div data-results></div></section>
      <div class="study-flow">${A.questions().length?'<button class="light" data-return>Other questions</button>':''}${reports.length?'<button class="light" data-saved>Saved reports</button>':''}</div>`
    if(one('[data-return]'))one('[data-return]').onclick=()=>open(null)
    if(reports.length)one('[data-saved]').onclick=()=>{c.settings={analysis_id:reports[0].analysis_id};changed()}
    let method=available.find(m=>m.id===s.method)||available[0]
    let side=conditions[s.side]?s.side:Math.max(0,conditions.findIndex(x=>x.id===s.contrast[0]))
    function inspect(){
      const group=method?.groups[side]
      if(!group)return
      s.method=method.id
      s.side=side
      const rows=s.subset==='all'||!group.time?group.rows:group.rows.filter(w=>w.hit)
      const w=rows[s.position]||rows[0]||group.rows[0]
      if(!w)return
      s.entity=w.entity
      linked({run_id:method.id,layer:a.layer,title:q.title},
        {recording_id:w.rec,entity_id:w.entity,start_s:w.start/1e6,end_s:w.end/1e6},false)
    }
    function select(next,i){
      if(!next||method===next&&i===side)return
      const group=next.groups[i]
      const now=Math.round(state.time*1e6)
      const row=side===i?group.rows.findIndex(w=>w.ep===state.ep&&w.entity===s.entity&&w.start<=now&&now<w.end):-1
      method=next
      side=i
      s.subset=row>=0||!group.time?'all':'hits'
      s.position=Math.max(0,row)
      draw()
      inspect()
    }
    function draw(){
      const k=fields[s.measure]
      const out=outcomes(d,s)
      const {pair}=out
      one('[data-change]').textContent=C.scope(out)
      one('.q-compare').innerHTML=C.methodRows(out,method?.index)
      for(const b of host.querySelectorAll('.q-run-button')){
        const next=available.find(m=>m.index===+b.dataset.method)
        b.dataset.resultLabel=q.title+' / '+next.name+' / '+E.measures[s.measure]
        b.dataset.resultAnchor=JSON.stringify({analysis_id:q.question_id,question_id:q.question_id,run_id:next.id,
          condition_ref:q.condition_ref,annotation_ref:q.annotation_ref,measure:s.measure,aggregation:out.paired?'paired_group_mean':'pooled_time',
          conditions:out.conditions.map(c=>c.id)})
        b.onclick=()=>select(next,side)
      }
      ConditionInference.render(one('.q-tests'),d,out,s.aggregation==='paired_group_mean',q.question_id)
      one('#exp-to').disabled=!s.contrast[0]
      const max=k==='share'?1:Math.max(.00001,...available.flatMap(m=>m.groups.map(g=>g[k])))
      one('[data-results]').innerHTML=out.rows.filter(r=>r.method.active).map(({method:m,units:u})=>{
        const diff=u&&pair?pairs(u,k,u.complete.reduce((scale,v)=>Math.max(scale,...v.values),max)):''
        return `<div class="exp-method"><div class="study-flow"><b>${h(m.name)}</b>${h(m.mapping.states.join(' + '))}</div>
          ${m.groups.map((g,i)=>{
            const units=new Set(g.rows.map(w=>w.group).filter(Boolean)).size
            return `<button class="exp-bar side-${i}" data-method-index="${m.index}" data-side="${i}" aria-pressed="${method===m&&side===i}" ${anchor(q,m,conditions[i],s.measure,s.aggregation)}>
              <span>${h(conditions[i].name)}</span><i><span style="width:${100*(g[k]||0)/max}%"></span></i><strong>${C.value(k,g[k])}</strong>
              <small>${fmt(g.time)} / ${fmt(g.exposure)} s | ${g.rows.length} observations | ${units?units+' units | ':''}${g.n} bouts</small></button>`
          }).join('')}${diff}</div>`
      }).join('')
      for(const button of host.querySelectorAll('[data-method-index]'))button.onclick=()=>{
        select(available.find(m=>m.index===+button.dataset.methodIndex),+button.dataset.side)
      }
      Memos.refresh()
    }
    one('#exp-metric').onchange=e=>{s.measure=e.target.value;draw()}
    one('#exp-weight').onchange=e=>{s.aggregation=e.target.value;draw()}
    one('#exp-from').onchange=one('#exp-to').onchange=e=>{
      const from=one('#exp-from'),to=one('#exp-to')
      if(from.value===to.value){
        const alternate=e.target===from?to:from
        alternate.value=conditions.find(v=>v.id!==e.target.value).id
      }
      s.contrast=from.value?[from.value,to.value]:[]
      draw()
    }
    one('[data-exp-download]').onclick=()=>{
      const out=outcomes(d,s)
      const header=['question','condition_revision','annotation_revision','run','condition','seconds','valid_s','observations',
        'bouts','time_share','bout_rate','mean_duration','feature','all_mean','mapped_mean','measure','weighting','paired_units',
        'contrast_from','contrast_to','from_value','to_value','change','display_value']
      const contrast=out.pair?out.conditions.map(c=>c.id):[null,null]
      csv(q.question_id,header,out.rows.filter(r=>r.method.active).flatMap(({method:m,values,units,delta})=>
        m.groups.map((g,i)=>[q.question_id,X.key(set),X.key(a),m.id,conditions[i].id,g.time,g.exposure,g.rows.length,
          g.n,g.share,g.rate,g.average,d.field?.feature_id,g.baseline,g.feature,s.measure,out.paired?'paired_group_mean':'pooled_time',
          units?.complete.length,...contrast,...(out.pair?values:[null,null]),delta,values[out.sides.indexOf(i)]])))
    }
    draw()
    queueMicrotask(()=>{if(host.isConnected)inspect()})
  }
  return {render,overview,states,data}
})()

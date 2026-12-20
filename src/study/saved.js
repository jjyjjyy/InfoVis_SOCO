window.SavedViews=(()=>{
  const {h,fmt,pct,option,download,csv}=StudyUI
  const list=type=>(BehaviorWorkbench.file||BehaviorWorkbench.original).analyses?.filter(r=>r.type===type||type==='classification'&&r.type==='prediction')||[]
  const listeners=new Set()
  const tick=()=>{for(const fn of listeners)fn()}
  function align(result,clip,peer){
    const {layer,run_id}=result
    const store=SocoSDK.store,meta=store.metadata
    const ep=meta.recordings.findIndex(r=>r.recording_id===clip.recording_id)
    const run=meta.runs.findIndex(r=>r.run_id===run_id)
    const rec=meta.recordings[ep]
    if(!rec||run<0)return false
    const tracks=meta.sets[layer]
    const index=tracks.findIndex((_,i)=>(!clip.entity_id||store.entity(ep,layer,i)===clip.entity_id)&&
      (!Demo.common||Demo.recordings[ep].slots[layer][i].has(run)))
    if(index<0)return false
    player.pause()
    const key={individual:'mouse',pair:'pairIndex',group:'groupIndex'}[layer]
    const runs=[run]
    const other=peer&&meta.runs.findIndex(r=>r.run_id===peer.run_id)
    if(other>=0&&other!==run&&(!Demo.common||Demo.recordings[ep].slots[layer][index].has(other)))runs.push(other)
    const change=state.layer!==layer||state.runs.join()!==runs.join()||(state[key]||0)!==index||state.recording!=null
    if(change){
      if(state.layer!==layer){
        state.query=initialQuery(layer)
        state.condition.code=0
        state.condition.kind='phase'
      }
      LayerMode.stop(state)
      state.layer=layer
      state[key]=index
      state.recording=null
      state.runs=runs
      state.alternate=meta.runs.findIndex((_,i)=>i!==run)
      if(state.alternate<0)state.alternate=run
      update(true)
    }
    return {ep,rec,layer,index,run_id}
  }
  function linked(result,clip,play,peer,at){
    const track=align(result,clip,peer)
    if(!track)return false
    const {ep,rec,layer,index,run_id}=track
    const start_us=rec.origin_us+Math.round(clip.start_s*1e6)
    const end_us=rec.origin_us+Math.round(clip.end_s*1e6)
    const ids=SocoSDK.store.query({layer,index,ep,start_us,end_us}).filter(r=>r.states[run_id]!=null&&r.end_us>start_us&&r.start_us<end_us).map(r=>r.id)
    const aligned=state.runs.length===2?ids.filter(id=>!state.all[id].missing):ids
    const visible=state.scope?aligned.filter(id=>state.scope.has(id)):aligned
    if(visible.length)select(visible,null,0,result.title)
    else clearSelection()
    state.ep=ep
    const time=Number.isFinite(at)&&at>=clip.start_s&&at<clip.end_s?at:clip.start_s
    player.seek(ep,time)
    show(time,true)
    if(play)player.toggle(clip.end_s)
    return true
  }
  function exportTable(a){
    if(a.type==='comparison'){
      const columns=['effect_id','metric','state_id','a','b','estimate','unit','n_A','n_B','ci_low','ci_high','p_adj']
      return csv(a.analysis_id,['analysis_id','run_id','contrast',...columns],a.effects.map(e=>[a.analysis_id,a.run_id,(e.contrast||a.conditions.map(c=>c.id)).join(' / '),...columns.map(k=>e[k])]))
    }
    const columns=['clip_id','recording_id','entity_id','start_s','end_s','condition','predicted','probability_B','split','fold']
    if(a.conditions.length!==2)columns.splice(columns.indexOf('probability_B'),1)
    if(a.clips.some(c=>c.probabilities))columns.push('probabilities')
    csv(a.analysis_id,['analysis_id','run_id',...columns,...(a.states||[])],a.clips.map(c=>[a.analysis_id,a.run_id,...columns.map(k=>k==='probabilities'?JSON.stringify(c[k]):c[k]),...c.shares||[]]))
  }
  function listen(sync,signal){
    listeners.add(sync)
    signal.addEventListener('abort',()=>listeners.delete(sync),{once:true})
  }
  function report(root,r,widgets,signal,peer){
    if(AnalysisFiles.schema(r.type)){
      listen(CustomResults.render(root,r,widgets,signal,linked),signal)
      return
    }
    const forecast=r.type==='classification'
    const names=new Map(r.conditions.map(c=>[c.id,c.name]))
    const clips=r.clips||[]
    const clip=r.parameters?.clip_s??r.clip_s
    root.innerHTML=`<div class="saved-context"><span>${h(r.model||r.run_id)} / ${h(r.layer)}${clip?' / '+h(clip)+' s clips':''} / [${r.conditions.map(c=>h(c.name)).join(', ')}]</span>
      ${ResultDetails.render(r)}</div>
      <div class="saved-summary"></div>
      <div class="saved-review" ${clips.length?'':'hidden'}>
        <div class="clip-line"><span class="clip-status"></span>
        <button class="light" data-move="-1" aria-label="Previous clip">Prev</button>
        <button class="light" data-move="1" aria-label="Next clip">Next</button>
        <button class="action" data-play>Play clip</button></div>
        <div class="clip-line clip-mask" hidden><span></span><button class="light" data-clear>Show all clips</button></div>
        <div class="clip-chart"></div>
      </div>
      <div class="saved-downloads"><button class="light" data-save="csv">CSV</button><button class="light" data-save="json">Result JSON</button>
        ${clips.length?'<button class="light" data-save="svg">SVG</button><button class="light" data-save="png">PNG</button>':''}</div>`
    const one=selector=>root.querySelector(selector)
    const chart=one('.clip-chart'),summary=one('.saved-summary'),status=one('.clip-status'),mask=one('.clip-mask')
    const all=clips.map((_,i)=>i)
    const records=SocoSDK.store.metadata.recordings
    let bars=[],current=-1,selected=all,lastTime='',preferred=-1
    const clear=()=>highlight(all,false)
    function sync(){
      if(!clips.length||signal.aborted)return
      const {ep,time}=state
      const key=ep+'/'+time
      if(key===lastTime)return
      lastTime=key
      const matches=i=>{
        const c=clips[i]
        return c&&c.recording_id===records[ep]?.recording_id&&time>=c.start_s&&time<c.end_s
      }
      const next=matches(preferred)&&selected.includes(preferred)?preferred:selected.find(matches)??-1
      if(next===current)return
      bars[current]?.classList.remove('now')
      current=next
      bars[current]?.classList.add('now')
      const c=clips[current]
      one('[data-play]').disabled=!c
      if(!c){status.textContent='No clip at this time';return}
      const recording=records[ep]
      const subject=StudyUI.subject(c.recording_id,r.layer,c.entity_id)
      status.title=[c.recording_id,c.entity_id,c.fold!=null?'Fold '+c.fold:''].filter(Boolean).join(' | ')
      const recName=recording.name||c.recording_id
      const duplicate=recName.split('/').at(-1)===names.get(c.condition)
      const parts=[names.get(c.condition),duplicate?'':recName,r.layer==='group'?null:subject,c.start_s+' - '+c.end_s+' s']
      if(forecast){
        parts.push('Predicted '+names.get(c.predicted),c.split)
        if(c.probabilities)parts.push(r.conditions.map(v=>v.name+' '+pct(c.probabilities[v.id])).join(' / '))
        if(c.probability_B!=null)parts.push('P('+r.conditions[1].name+') '+pct(c.probability_B))
      }
      status.textContent=parts.filter(Boolean).join(' | ')
    }
    function inspect(i,play=false){
      preferred=i
      lastTime=''
      if(!linked(r,clips[i],play,peer))status.textContent='No linked recording or subject for this clip.'
      else sync()
    }
    function highlight(ids,seek=true){
      selected=ids
      mask.hidden=ids.length===all.length
      mask.querySelector('span').textContent=ids.length+' of '+all.length+' clips highlighted'
      const kept=new Set(ids)
      bars.forEach((node,i)=>node.classList.toggle('dim',!kept.has(i)))
      for(const button of root.querySelectorAll('[data-move]'))button.disabled=!ids.length
      lastTime=''
      if(seek&&ids.length)inspect(ids[0])
      else sync()
    }
    function measure(effect){
      if(!clips.length)return
      chart.innerHTML=SavedChart.draw(r,effect)
      bars=[]
      for(const node of chart.querySelectorAll('[data-clip]')){
        const clip=clips[+node.dataset.clip]
        bars[+node.dataset.clip]=node
        node.dataset.resultAnchor=JSON.stringify({analysis_id:r.analysis_id,clip_id:clip.clip_id})
        node.dataset.resultLabel=r.title+' / '+clip.clip_id
      }
      current=-2
      const members=effect?.members&&new Set(effect.members)
      highlight(members?all.filter(i=>members.has(clips[i].clip_id)):all,false)
    }
    measure(r.effects?.[0])
    summary.dataset.resultAnchor=JSON.stringify({analysis_id:r.analysis_id})
    summary.dataset.resultLabel=r.title
    if(widgets.summary)widgets.summary(summary,{result:r,h,pct,fmt,highlight,measure,adjusted:ConditionInference.adjusted})
    else summary.hidden=true
    chart.onkeydown=e=>{
      if(e.target.closest('[data-clip]')&&['Enter',' '].includes(e.key)){
        e.preventDefault()
        e.stopPropagation()
        e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))
      }
    }
    root.onclick=e=>{
      const node=e.target.closest('[data-clip],[data-play],[data-save],[data-move],[data-clear]')
      if(!node)return
      const d=node.dataset
      if('clip' in d){
        if(!selected.includes(+d.clip))clear()
        inspect(+d.clip)
      }else if('play' in d&&current>=0)inspect(current,true)
      else if('clear' in d)clear()
      else if(d.move&&selected.length){
        const i=selected.indexOf(current)
        inspect(selected[(i<0?(+d.move>0?0:selected.length-1):i+Number(d.move)+selected.length)%selected.length])
      }else if(d.save==='json')download(r.analysis_id+'.json',JSON.stringify(r,null,2),'application/json')
      else if(d.save==='csv')exportTable(r)
      else if(d.save)SavedChart.save(r,one('.clip-chart svg'),d.save)
    }
    listen(sync,signal)
  }
  function render(host,type,c,changed,signal,widgets){
    const reports=list(type)
    host.classList.toggle('prediction-view',type==='classification')
    if(type==='comparison'&&!reports.some(r=>r.analysis_id===c.settings?.analysis_id)&&
        (ExperimentView.entries().length||!reports.length||c.settings?.study||c.settings?.experiment)){
      c.settings??={}
      const sync=QuestionView.render(host,c,reports,changed,signal,linked)
      if(sync)listen(sync,signal)
      return
    }
    if(!reports.length){
      host.innerHTML='<div class="saved-empty"><strong>No saved '+(type==='classification'?'predictions':type==='comparison'?'comparisons':'results')+'</strong><p>Add a result JSON in Manage files.</p><button class="light">Manage project files</button></div>'
      host.querySelector('button').onclick=()=>el('study-data').click()
      return
    }
    const byId=id=>reports.find(r=>r.analysis_id===id)
    const a=byId(c.settings?.analysis_id)||reports[0]
    const candidates=r=>r.type==='prediction'?reports.filter(v=>v.type===r.type&&v!==r).sort((x,y)=>Number(y.question_id===r.question_id)-Number(x.question_id===r.question_id)):ResultMatch.candidates(r,reports.filter(v=>v.type===r.type))
    const peers=candidates(a)
    const b=peers.find(r=>r.analysis_id===c.settings?.compare_id)
    const choices=(items,r)=>items.map(item=>option(item.analysis_id,item.title+(items.some(o=>o!==item&&o.title===item.title)?' | '+item.analysis_id:''),r.analysis_id)).join('')
    if(!byId(c.settings?.analysis_id)||c.settings.compare_id&&!b)c.settings={analysis_id:a.analysis_id}
    const pair=!!b
    const prediction=a.type==='prediction'
    const estimates=pair?[]:ResultMatch.savedEffects(a,reports)
    const saved=estimates.find(g=>g.effect.effect_id===c.settings.effect)||estimates[0]
    host.innerHTML=`${type==='comparison'?'<div class="q-provenance"><strong>Saved analysis</strong><small>Estimates and adjusted p-values from the imported report</small></div>':''}<div class="saved-picker${pair?' comparing-runs':''}"><label>Analysis result<select id="analysis-result">${choices(reports,a)}</select></label>
        ${pair?'<label>Compare with<select id="analysis-peer">'+choices(peers,b)+'</select></label>':''}
        ${reports.length>1&&!AnalysisFiles.schema(type)?'<button type="button" class="light" data-compare-result aria-pressed="'+pair+'" '+(peers.length?'':'disabled title="No other model has the same analysis and matching clips"')+'>'+(pair?'Close comparison':type==='comparison'?'Compare reports':'Compare results')+'</button>':''}</div>
      ${saved?'<section class="q-estimates">'+QuestionCharts.estimates(a,estimates,saved.effect.effect_id)+'</section>':''}
      ${type==='comparison'?'<div class="q-return"><button class="light" data-questions>Research questions</button><button class="light" data-ask>New question</button></div>':''}
      ${prediction?'<div class="study-report"></div>':`${pair?'<div class="paired-results"></div><details class="paired-originals"><summary>Individual reports</summary>':''}
      <div class="saved-grid${pair?' dual':''}"><section></section>${pair?'<section></section>':''}</div>${pair?'</details>':''}`}`
    const set=(x,y,effect)=>{
      player.pause()
      const preserve=prediction&&a.analysis_id===x?c.settings:c.settings.returnTo?{returnTo:c.settings.returnTo}:{}
      c.settings={...preserve,analysis_id:x,compare_id:y&&x!==y?y:undefined,...(effect?{effect}:{})}
      changed()
      if(x!==a.analysis_id||pair&&!y){
        const next=byId(x)
        const rec=SocoSDK.store.metadata.recordings[state.ep]?.recording_id
        const clip=next.clips?.find(s=>s.recording_id===rec&&s.start_s<=state.time&&state.time<s.end_s)
        if(clip)align(next,clip,byId(y))
      }
    }
    host.querySelector('#analysis-result').onchange=e=>{
      const next=byId(e.target.value)
      const options=pair?candidates(next):[]
      const other=next.type==='prediction'&&next.question_id!==a.question_id?null:options.includes(b)?b:options[0]
      set(next.analysis_id,other?.analysis_id)
    }
    if(type==='comparison'){
      const open=q=>{
        player.pause()
        const target=q||QuestionAnnotations.questions().find(item=>{
          const origin=byId(item.analysis_id)
          return a.question_id&&origin?.question_id===a.question_id
        })
        c.settings=c.settings.returnTo||{study:target?.id||true,run:a.run_id}
        changed()
      }
      host.querySelector('[data-questions]').onclick=()=>open(QuestionAnnotations.questions().find(q=>q.analysis_id===a.analysis_id))
      host.querySelector('[data-ask]').onclick=()=>ExperimentEditor.edit(null,q=>{c.settings={experiment:q.question_id};changed()},a)
    }
    if(saved){
      const panel=host.querySelector('.q-estimates')
      panel.onchange=e=>{if(e.target.id==='saved-measure')set(a.analysis_id,null,e.target.value)}
      panel.onclick=e=>{
        const b=e.target.closest('[data-estimate]')
        if(b)set(b.dataset.estimate,null,c.settings.effect||saved.effect.effect_id)
      }
      host.querySelector('.saved-grid').addEventListener('click',e=>{
        const b=e.target.closest('[data-effect]')
        if(!b)return
        const effect=a.effects[+b.dataset.effect]
        if(!estimates.some(g=>g.effect===effect))return
        c.settings.effect=effect.effect_id
        panel.innerHTML=QuestionCharts.estimates(a,estimates,c.settings.effect)
      })
    }
    const compare=host.querySelector('[data-compare-result]')
    if(compare)compare.onclick=()=>set(a.analysis_id,pair?null:peers[0]?.analysis_id)
    if(pair)host.querySelector('#analysis-peer').onchange=e=>set(a.analysis_id,e.target.value)
    if(prediction){
      PredictionView.render(host.querySelector('.study-report'),a,b,peers,c.settings,linked)
      return
    }
    if(pair){
      const sync=PairedResults.render(host.querySelector('.paired-results'),a,b,linked,signal)
      listen(sync,signal)
    }
    host.querySelectorAll('.saved-grid>section').forEach((root,i)=>report(root,i?b:a,widgets,signal,i?a:b))
    if(saved){
      const index=a.effects.indexOf(saved.effect)
      if(index>0)host.querySelector('[data-effect="'+index+'"]')?.click()
    }
  }
  return {list,render,tick}
})()

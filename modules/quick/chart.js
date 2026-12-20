function createDashboard(services) {
  const {ui: StudyUI, table: BehaviorData, contrast: Contrast} = services
  const StudyResults = createResults(services)
  const {h,fmt,pct,seconds,unit,picker,color,swatch,card,button,actions,csv}=StudyUI
  const {sum,analyze,common,summarize,vectors}=Contrast
  const letters=['A','B']
  function schedule(result,ctx,finish){
    const {target}=ctx.opts
    const work=result.clips.length*result.states.length
    if(work>300000)return finish({reason:'Too many inputs for a quick check. Use longer clips or External results.'})
    if(target==='source'&&result.sections.length!==2)return finish({reason:'Use one continuous interval and one subject per video for a source comparison.'})
    const rows=vectors(result)
    const script=fitLogistic.toString()+'\n'+predictClips.toString()+'\nonmessage=e=>postMessage(predictClips(...e.data))'
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
    try{
      const worker=new Worker(url)
      ctx.signal.addEventListener('abort',()=>worker.terminate(),{once:true})
      worker.onmessage=e=>{worker.terminate();if(!ctx.signal.aborted)finish(e.data)}
      worker.onerror=()=>{worker.terminate();finish({reason:'Background calculation failed. Try a smaller sample.'})}
      worker.postMessage([rows,target])
    }catch{
      if(work>20000)finish({reason:'Enable workers or use fewer clips.'})
      else setTimeout(()=>{if(!ctx.signal.aborted)finish(predictClips(rows,target))},0)
    }finally{URL.revokeObjectURL(url)}
  }
  function runPanel(host,ctx,result,run){
    const {opts,plan}=ctx
    const {clips,states,totals,excluded}=result
    const colors=states.map((_,i)=>color(ctx.layer,i))
    const condition=s=>plan.names[s]
    const [first,second]=letters.map(s=>h(condition(s)))
    const display=rec=>ctx.data.recordings.find(r=>r.recording_id===rec)?.name||rec
    const who=(rec,entity)=>entity.startsWith(rec+'/')?'':entity+' | '
    const unitName=f=>f?ctx.data.units.get(f)||'units':'pp'
    const label=c=>c.s.rec+' | '+c.entity+' | '+seconds(c.a)+' - '+seconds(c.b)+' s'
    const stats=states.map(state=>summarize(result,{state}))
    const selectable=Array.from(ctx.data.units.keys()).filter(f=>result.rows.some(r=>Number.isFinite(r.v[f])))
    const choices=[...states.map((name,i)=>['s'+i,'Share | '+name]),...selectable.map((f,i)=>['m'+i,unit(ctx.data,f)])]
    if(!opts.measures)opts.measures=new Map()
    let forecasts=new Map(),current=null
    host.innerHTML=`<div class="st-line"><h2>${h(run)}</h2>
      ${button('results','External results') }${button('save','Save CSV')}</div>
      <p>${letters.map(s=>h(condition(s))+' | '+seconds(totals[s])+' s').join(' &nbsp; / &nbsp; ')} &nbsp; | &nbsp; Excluded ${seconds(excluded)} s | ${clips.filter(c=>c.complete).length} / ${clips.length} complete clips</p>
      <section class="st-score" aria-live="polite"></section>
      <h3>State share by clip (%)</h3>
      <div class="st-keys">${states.map((s,i)=>`<span>${swatch(colors[i])}${h(s)}</span>`).join('')}</div>
      <div class="st-bars"></div><div class="st-detail" aria-live="polite"></div>
      <div class="st-line"><h3>Change by group</h3>${picker('measure-'+ctx.runs.indexOf(run),'Measure',choices,opts.measures.get(run))}</div>
      <div class="st-change"></div>
      <details><summary>All state shares | observed time</summary>
        <div class="st-scroll"><table><thead><tr><th>State</th><th>${first} (%)</th><th>${second} (%)</th><th>${second} - ${first} (pp)</th></tr></thead>
          <tbody>${stats.map(({pool},i)=>`<tr><th>${swatch(colors[i])}${h(states[i])}</th><td>${fmt(pool.a.value)}</td><td>${fmt(pool.b.value)}</td><td>${fmt(pool.delta)}</td></tr>`).join('')}</tbody></table></div></details>
      <section class="st-external"></section>`
    const bars=host.querySelector('.st-bars'),detail=host.querySelector('.st-detail')
    const groups=Contrast.groupBy(clips,c=>BehaviorData.key(c.s.id,c.entity))
    const steps=[...groups.values()].reduce((m,g)=>Math.max(m,g.length),1)
    let offset=0
    bars.innerHTML=[...groups.values()].map(list=>{
      const {s,entity}=list[0]
      return `<div class="st-band"><div><b>${h(condition(s.side))}</b> | ${h(display(s.rec))} | ${h(who(s.rec,entity))}${seconds(s.a)} - ${seconds(s.b)} s</div>
        <div class="st-stacks" style="--steps:${steps}">${list.map(c=>{
          const text=label(c)+' | '+seconds(c.observed)+' s observed'+(c.observed?' | '+c.shares.map((p,i)=>p?states[i]+' '+pct(p):'').filter(Boolean).join(', '):'')
          return `<button data-bin="${offset++}" title="${h(text)}" aria-label="${h(text)}" ${c.observed?'':'disabled'} class="${c.complete?'':'st-partial'}">
            <span>${c.shares.map((p,i)=>p?`<i style="background:${colors[i]};height:${100*p}%"></i>`:'').join('')}</span><small>${seconds(c.a)}</small></button>`
        }).join('')}</div></div>`
    }).join('')+'<p>Clip start (s) | Dashed: partial clip | Blank: no data</p>'
    const bands=[...bars.querySelectorAll('[data-bin]')]
    let last = []
    function highlight() {
      const {recording, time} = ctx.clock()
      const next = clips.flatMap((clip, i) =>
        clip.s.rec === recording && time >= clip.a && time < clip.b && clip.observed ? [i] : []
      )
      if (last.length === next.length && last.every((id, i) => id === next[i])) return
      for (const i of last) bands[i].classList.remove('st-playing')
      for (const i of next) bands[i].classList.add('st-playing')
      last = next
    }
    ctx.events.addEventListener('time', highlight, {signal: ctx.signal})
    highlight()
    const describe=i=>{
      const c=clips[i],p=forecasts.get(c.id)
      detail.textContent=label(c)+' | '+c.shares.map((v,j)=>v?states[j]+' '+pct(v):'').filter(Boolean).join(', ')+(p?' | Predicted '+condition(letters[p.guess])+' | P('+plan.names.B+') '+pct(p.p):'')
    }
    bars.onclick=e=>{
      const b=e.target.closest('[data-bin]')
      if(!b)return
      current=+b.dataset.bin
      bars.querySelector('[aria-pressed=true]')?.removeAttribute('aria-pressed')
      b.setAttribute('aria-pressed','true')
      describe(current)
      ctx.pick(clips[current].items)
    }
    const select=host.querySelector('select')
    function differences(){
      opts.measures.set(run,select.value)
      const i=+select.value.slice(1),metric=select.value[0]==='m'?selectable[i]:null
      const summary=metric?summarize(result,{metric}):stats[i]
      const {groups,paired,delta,means,named,pool}=summary
      const scale=groups.reduce((v,g)=>Math.max(v,Math.abs(g.delta||0)),Math.abs(delta||0))||1
      const row=(name,a,b,d,n)=>`<tr><td>${n==null?'<b>'+h(name)+'</b>':`<button data-group="${n}" class="light">${h(name)}</button>`}</td>
        <td>${fmt(a)}</td><td>${fmt(b)}</td><td><div class="st-effect">${d==null?'':`<i style="left:${50+46*d/scale}%"></i>`}</div></td><td>${fmt(d)}</td></tr>`
      const div=host.querySelector('.st-change')
      div.innerHTML=`<div class="st-scroll"><table><thead><tr><th>${named?'Group':'Group / recording'}</th><th>${first}</th><th>${second}</th><th>Lower in ${second} &nbsp; | &nbsp; Higher in ${second}</th><th>${second} - ${first} (${h(unitName(metric))})</th></tr></thead>
        <tbody>${groups.map((g,j)=>row(g.name,g.a.value,g.b.value,g.delta,j)).join('')}
        ${row(paired?'Paired mean':'Group mean',...means,delta)}${row('Pooled',pool.a.value,pool.b.value,pool.delta)}</tbody></table></div>
        <p>${paired?paired+' paired groups':'Equal group weights'} | ${first} ${fmt(pool.a.n)} / ${second} ${fmt(pool.b.n)} ${metric?'observations':'s'}</p>`
      div.onclick=e=>{
        const b=e.target.closest('[data-group]')
        if(b)ctx.pick(groups[+b.dataset.group].sections.flatMap(t=>t.parts.map(p=>p.r)))
      }
    }
    select.onchange=differences
    differences()
    function save(){
      csv('behaviall-comparison',['run_id','clip_id','recording_id','entity_id','start_s','end_s','group_id','condition','observed_s','complete','predicted','probability_B','fold',...states.map(s=>s+' (%)')],clips.map(c=>{
        const f=forecasts.get(c.id)
        return [run,c.id,c.s.rec,c.entity,seconds(c.a),seconds(c.b),c.s.group,c.s.side,seconds(c.observed),c.complete,f?letters[f.guess]:'',f?.p,f?.fold,...c.shares.map(p=>c.observed?100*p:'')]
      }))
    }
    actions(host,{save,results(){StudyResults.open(ctx,result,run,data=>StudyResults.show(host.querySelector('.st-external'),data,result,ctx.pick,plan.names))}})
    return function predict(){
      const box=host.querySelector('.st-score')
      box.textContent='Calculating held-out predictions...'
      schedule(result,ctx,score=>{
        if(score.reason){box.textContent=score.reason;return}
        forecasts=new Map(score.predictions.map(p=>[p.id,p]))
        const errors=clips.filter(c=>{const f=forecasts.get(c.id);return f&&f.guess!==f.side})
        box.innerHTML=`<div class="st-line"><strong>Balanced accuracy ${pct(score.accuracy)}</strong><span>${first} ${pct(score.rates[0])} | ${second} ${pct(score.rates[1])} | ${forecasts.size} scored</span>${errors.length?button('errors','Inspect errors ('+errors.length+')'):''}</div>
          <p>1 = ${first} | 2 = ${second} | Orange = error | ${opts.target==='source'?'5 time blocks, 1 adjacent clip excluded per side':'Held-out groups'}</p>`
        for(const b of bars.querySelectorAll('[data-bin]')){
          const c=clips[+b.dataset.bin],p=forecasts.get(c.id)
          if(!p)continue
          b.classList.toggle('st-error',p.side!==p.guess)
          b.querySelector('small').textContent=(p.guess+1)+' '+seconds(c.a)
        }
        if(current!==null)describe(current)
        actions(box,{errors(){ctx.pick(errors.flatMap(c=>c.items))}})
      })
    }
  }
  function dashboard(host,ctx){
    const {opts,runs,plan,rows}=ctx
    const matched=common(rows,runs)
    const controls=`<div class="st-line"><label>Clip duration (s)<input id="st-seconds" type="number" min=".000001" step="any" value="${opts.seconds}"></label>
      ${picker('st-predict-target','Predict',[['condition','Condition'],['source','Video source']],opts.target)}
      ${button('update','Update')}${button('predict','Run quick check','action')}</div>
      <p>${matched.length/runs.length} matched observations${runs.length>1?' | '+(rows.length-matched.length)+' unmatched assignments excluded':''} | Logistic regression on state shares</p>`
    host.innerHTML=card('Condition comparison',controls)+'<div class="st-lineup"></div>'
    const body=host.lastElementChild
    let runChecks=[]
    function paint(){
      opts.cancel?.()
      const controller=new AbortController()
      opts.cancel=()=>controller.abort()
      controller.signal.addEventListener('abort',()=>ctx.signal.removeEventListener('abort',opts.cancel),{once:true})
      ctx.signal.addEventListener('abort',opts.cancel,{once:true})
      body.replaceChildren()
      runChecks=[]
      try{
        const sec=+host.querySelector('#st-seconds').value
        if(!Number.isFinite(sec)||sec<.000001)throw Error('Enter a positive clip duration.')
        opts.seconds=sec
        opts.target=host.querySelector('#st-predict-target')?.value||opts.target
        if(!matched.length)throw Error('No common observations for these models and filters.')
        for(const run of runs){
          const data=matched.filter(r=>r.run===run)
          const states=[...ctx.data.names.get(BehaviorData.key(ctx.layer,run))]
          const result=analyze(data,plan,sec,states)
          if(!result.clips.length)throw Error('No matching labeled intervals. Check the recording and target.')
          const panel=document.createElement('section')
          panel.className='study-card'
          body.append(panel)
          runChecks.push(runPanel(panel,{...ctx,signal:controller.signal},result,run))
        }
      }catch(err){body.textContent=err.message;runChecks=[]}
    }
    actions(host.firstElementChild,{update:paint,predict(){paint();runChecks.forEach(fn=>fn())}})
    for(const e of host.querySelectorAll('#st-predict-target,#st-seconds'))e.onchange=paint
    paint()
  }
  return {dashboard}
}

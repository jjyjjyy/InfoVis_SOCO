const QuestionCharts=(()=>{
  const {h,fmt,pct,seconds}=StudyUI
  const metrics={share:'Time share',rate:'Bouts / min',average:'Mean bout length',longest:'Longest bout',median:'Median bout length',time:'Total time'}
  const value=(key,v)=>v==null?'-':key==='share'?pct(v):key==='rate'?fmt(v)+' / min':fmt(v)+' s'
  const delta=(key,a,b)=>{
    if(a==null||b==null)return '-'
    const d=b-a
    return (d>0?'+':'')+(key==='share'?(100*d).toFixed(1)+' pp':value(key,d))
  }
  function scope(out){
    const [a,b]=out.conditions
    const basis=out.paired?'Paired unit means':out.tests?(out.tests.byId?'Mean across units':'Mean across recordings'):'Pooled observations'
    if(!out.pair)return basis
    return basis+' / '+b.name+' - '+a.name+(out.key==='share'?' (percentage points)':'')
  }
  const clock=us=>{
    const t=seconds(us)
    return Math.floor(t/60)+':'+(t%60).toFixed(3).replace(/\.?0+$/,'').replace(/^(\d)(\.|$)/,'0$1$2')
  }
  const span=w=>clock(w.start)+' - '+clock(w.end)
  function methodRows(out,index){
    const {rows,conditions,pair,key}=out
    const max=key==='share'?1:Math.max(.0001,...rows.flatMap(r=>r.values?.map(v=>v??0)||[]))
    const head=conditions.map((c,i)=>'<span><i class="q-dot side-'+out.sides[i]+'"></i>'+h(c.name)+'</span>').join('')
    return `<div class="q-methods" style="--columns:${conditions.length};min-width:${150+conditions.length*80+(pair?80:0)}px">
      <div class="q-grid q-legend"><span>Clustering method</span>${head}${pair?'<span>Difference</span>':''}</div>`+rows.map(({method:m,values,columns,sample})=>{
      const sub=m.missing.length?'Missing '+m.missing.join(', '):m.mapping?m.mapping.states.join(' + '):'Not assigned'
      const name='<span class="q-run"><strong>'+h(m.name)+'</strong><small>'+h(sub)+(sample?.paired?' / paired':'')+'</small></span>'
      if(!values)return '<div class="q-grid q-unmapped">'+name+'<span>Not included</span></div>'
      const cells=values.map((v,i)=>{
        const g=m.groups[out.sides[i]]
        const n=columns?.[i].points.length
        const base=n!=null?n+' units':fmt(g.time)+' of '+fmt(g.exposure)+' s / '+g.n+' bouts'
        return `<span class="q-cell side-${out.sides[i]}" data-side="${out.sides[i]}" title="${h(conditions[i].name+' / '+base)}"><b>${value(key,v)}</b>${n!=null?'<small>n='+n+'</small>':''}
          <i><em style="width:${100*(v??0)/max}%"></em></i></span>`
      }).join('')
      return `<button type="button" class="q-grid q-run-button" data-method="${m.index}" aria-pressed="${index===m.index}">
        ${name}${cells}${pair?'<span class="q-delta"><strong>'+delta(key,...values)+'</strong></span>':''}</button>`
    }).join('')+'</div>'
  }
  function estimates(report,groups,id){
    const group=groups.find(g=>g.effect.effect_id===id)||groups[0]
    const {conditions,rows,effect}=group
    const caption=g=>g.effect.metric+' / '+g.conditions.map(c=>c.name).join(' vs ')
    const choose=groups.length===1?'<span>'+h(caption(group))+'</span>':
      StudyUI.picker('saved-measure','Measure',groups.map(g=>[g.effect.effect_id,caption(g)]),effect.effect_id)
    const levels=rows.some(r=>r.effect.a!=null||r.effect.b!=null)
    const intervals=rows.some(r=>r.effect.ci_low!=null)
    const p=rows.some(r=>r.effect.p_adj!=null)
    const notes=rows.some(r=>r.effect.interpretation)
    const cells=rows.map(({report:r,effect:v})=>{
      const name=ResultMatch.model(r)
      const title=rows.some(i=>i.report!==r&&ResultMatch.model(i.report)===name)?name+' / '+r.analysis_id:name
      return `<tr><th><button data-estimate="${h(r.analysis_id)}" aria-pressed="${report===r}">${h(title)}</button></th>
        ${levels?'<td>'+fmt(v.a)+'</td><td>'+fmt(v.b)+'</td>':''}<td><strong>${fmt(v.estimate)} ${h(v.unit)}</strong></td>
        ${intervals?'<td>'+(v.ci_low==null?'-':fmt(v.ci_low)+' to '+fmt(v.ci_high))+'</td>':''}
        ${p?'<td>'+ConditionInference.adjusted(v.p_adj)+'</td>':''}
        ${notes?'<td>'+h(v.interpretation||'')+'</td>':''}</tr>`
    }).join('')
    return `<div class="q-bar"><h3>${h(report.question_title||report.question_id)}</h3>${choose}</div>
      <div class="q-summary"><table><thead><tr><th>Method</th>${levels?conditions.map(c=>'<th>'+h(c.name)+'</th>').join(''):''}<th>Saved estimate</th>
        ${intervals?'<th>Interval</th>':''}${p?'<th>Adj. p</th>':''}${notes?'<th>Analyst interpretation</th>':''}</tr></thead><tbody>${cells}</tbody></table></div>`
  }
  function summary(data,model){
    const {conditions}=data
    const show=(g,key)=>'<td>'+value(key,g[key])+'</td>'
    const label=i=>'<th><button class="exp-bar side-'+i+'" data-method-index="'+model.index+'" data-side="'+i+'" aria-pressed="false" '+(model.groups[i].exposure?'':'disabled')+'><i class="q-dot"></i>'+h(conditions[i].name)+'</button></th>'
    return `<div class="q-summary"><table><thead><tr><th>Condition</th><th>Observed</th><th>In behavior</th><th title="One continuous period in the mapped states">Bouts</th><th>Mean bout</th><th>Longest</th></tr></thead><tbody>${model.groups.map((g,i)=>
      '<tr>'+label(i)+show(g,'exposure')+show(g,'time')+'<td>'+g.n+'</td>'+show(g,'average')+show(g,'longest')+'</tr>').join('')}</tbody></table></div>`
  }
  function timeline(bins,conditions){
    const tracks=new Map()
    for(const [i,w] of bins.entries()){
      const k=JSON.stringify([w.side,w.rec,w.entity])
      if(!tracks.has(k))tracks.set(k,[])
      tracks.get(k).push({w,i})
    }
    return [...tracks.values()].map(row=>{
      const {rec,side,entity,ep}=row[0].w
      const recName=SocoSDK.store.metadata.recordings[ep].name||rec
      const same=recName===conditions[side].name
      const all=tracks.size>2
      const label=conditions[side].name+(same?'':' / '+recName)+(all&&new Set(bins.filter(b=>b.rec===rec).map(b=>b.entity)).size>1?' / '+entity:'')
      return `<div class="q-series side-${side}"><div><strong>${h(label)}</strong><small>${span({start:row[0].w.start,end:row.at(-1).w.end})}</small></div>
        <div>${row.map(({w,i})=>{
          const description=label+' | '+span(w)+' | '+pct(w.share)+' | '+fmt(seconds(w.hit))+' of '+fmt(seconds(w.total))+' s'
          return '<button data-bin="'+i+'" title="'+h(description)+'" aria-label="'+h(description)+'"><i style="height:'+100*w.share+'%"></i><small>'+Math.round(w.share*100)+'%</small></button>'
        }).join('')}</div></div>`
    }).join('')
  }
  return {metrics,value,delta,scope,estimates,methodRows,summary,timeline}
})()

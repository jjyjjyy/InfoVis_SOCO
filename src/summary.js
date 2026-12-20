const Summary = (() => {
  const {percent}=Charts
  const options=(values,choice)=>values.map((label,value)=>
    `<option value="${value}" ${value===choice?'selected':''}>${label}</option>`).join('')
  const menu=(id,title,list,choice)=>`<label class="field">${title}<span class="select"><select id="${id}" aria-label="${title}">${
    Object.entries(list).map(([key,label])=>`<option value="${key}" ${String(choice)===key?'selected':''}>${label}</option>`).join('')
  }</select><svg class="icon"><use href="#chevron"/></svg></span></label>`
  const dot=color=>`<i class="dot" style="--color:${color}"></i>`
  const fmt=(v,n=2)=>v==null?'-':v.toFixed(n)
  const signed=(n,digits=2)=>n==null?'-':`${n>0?'+':''}${fmt(n,digits)}`
  const side=(ctx,i)=>ctx.runs.length===2?`${i?'B':'A'} | `:''
  const measures=Object.fromEntries(Object.keys(Demo.layers).map(layer=>[layer,SocoData.measures(Demo,layer)]))
  function reset(){
    for(const key of Object.keys(measures))delete measures[key]
    for(const key of Object.keys(Demo.layers))measures[key]=Demo.common?Demo.layers[key].measures:SocoData.measures(Demo,key)
  }
  const axes=ctx=>ctx.view==='details'?measures[ctx.layer]:{x:Demo.layers[ctx.layer].axes[0],y:Demo.layers[ctx.layer].axes[1]}
  const ordered=(layer,key)=>[...new Set([key,'x','y',...Object.keys(measures[layer])])].filter(k=>Object.hasOwn(measures[layer],k))
  function meaning(layer,key){
    if(Demo.common)return ''
    const member=layer==='individual'?'':'Mean across members. '
    const dt=Demo.real?'100 ms':'one frame'
    const notes={
      jitter:member+'Offset from the midpoint of neighboring positions (RMS). Turns and tracking noise both affect jitter.',
      distance_traveled:member+'Path length of the body center within each window.'+(Demo.real?' Same path as speed x 0.9 s.':''),
      displacement:'Straight-line distance from the first to the last body center.',
      max_speed:'Highest speed over '+dt+(layer==='individual'?'.':' across all members.'),
      speed_sd:layer==='group'?'Variation in mean speeds across the four mice.':'Variation in speed within each window.',
      faster_speed:'Higher of the two window-average speeds.',
      slower_speed:'Lower of the two window-average speeds.',
      alignment:'Trunk direction agreement weighted by movement. Opposing directions give negative values.',
      spread_change:'Final spread minus initial spread. Negative values indicate convergence.'
    }
    return notes[key]||''
  }
  const range=(id,title,value)=>`<label class="field">${title}<input type="number" step="any" placeholder="Any" id="${id}" value="${value}"></label>`
  const relations={similarity:'Distribution similarity',distance:'Centroid distance',next:'State transitions',cross:'Cross-layer',method:'Method match'}
  function query(ctx) {
    const {view,query:q}=ctx
    if (view==='clusters') return ''
    if (view==='details') return [
      menu('metric','Measure',axes(ctx),q.metric),
      menu('chart','Show',{points:'Data points',mean:'Means',median:'Medians',hist:'Distribution'},q.chart),
      menu('sort',ctx.runs.length>1?'Order by A':'Order by',{state:'State',desc:'Mean (high first)',asc:'Mean (low first)',count:'Sample size (high first)'},q.sort),
      range('low','Minimum',q.low),range('high','Maximum',q.high),
      '<button class="light" id="reset-query">Reset query</button>'
    ].join('')
    if (view==='relationships') return RelationView.controls(ctx)
    return ''
  }

  function hint(ctx) {
    if(ctx.view==='clusters'&&ClusterProjection.active(ctx))return LayerMode.active(ctx)?'Separate t-SNE map per layer':ctx.runs.length===2?'Shared t-SNE map, colors by model':'t-SNE | One point per window'
    if(ctx.view==='clusters')return Demo.common?'One point per window':Demo.step+' s per point'
    if(ctx.view==='details')return ctx.detailBase?'Gray = full sample':''
    if(ctx.view==='relationships')return {
      next:'Rows: current state / Columns: next state',
      cross:'Same window across layers',
      method:'Same window across models',
      distance:'Cluster centers in the two plotted features',
      similarity:'Overlap in the two plotted features'
    }[ctx.relation]||''
    return ''
  }

  function sampleLabel(ctx) {
    const base=ctx.detailBase?.scope?.length??ctx.available.length
    const total=ctx.rows.length
    if(ctx.view==='relationships'&&ctx.relation==='next'&&ctx.selectedEdges?.size&&ctx.selection){
      return `${ctx.selectedEdges.size} transitions | ${ctx.selection.size} endpoint windows`
    }
    if(ctx.detailBase)return `${total} of ${base} windows selected`
    const label=ctx.scope?`${total} of ${base} windows in filter`:`${total} windows`
    const selected=ctx.selection?.size
    const edges=ctx.edgeScope?` | ${ctx.edgeScope.size} transitions`:''
    return (selected?`${label} | ${selected} highlighted`:label)+edges
  }

  function tools(ctx) {
    const {view,names,colors}=ctx
    if (view==='clusters'||view==='details') {
      const source=ctx.results.find(r=>r.reference)
      const labels=(source?.reference||ctx.results[0]).groups
      const compare=view==='clusters'&&ctx.runs.length===2
      const legend=Analysis.detailCodes(ctx).map(i=>{
        const dotName=dot(colors[i])+names[i]
        if(view==='clusters')return `<button data-state="${i}" aria-pressed="${!ctx.hidden.has(i)}">${dotName}</button>`
        const n=labels.find(g=>g.code===i)?.n||0
        const chosen=source?.groups.some(g=>g.code===i&&g.n)
        const style=source?(chosen?'chosen-state':'context-state'):''
        const lane=ctx.runs.length===2?(source===ctx.results[1]?'B':'A'):Demo.layers[ctx.layer].title
        const tip=`${lane} | ${names[i]} | `+(n?`${n} windows`:'No matching windows.')
        return `<button data-state="${i}" class="info-state ${style}" title="${tip}" aria-pressed="${!!chosen}" ${n?'':'disabled'}>${dotName}</button>`
      }).join('')
      const filter=compare?`<label title="Filters by ID text only. Equal IDs can represent different behaviors.">
        <input id="different" type="checkbox" ${ctx.differences?'checked':''}>Different IDs</label>`:''
      const choose=ctx.runs.map((_,i)=>`<button data-choose="${i}" class="light">${ctx.runs.length===1?'Select shown':`Select ${i?'B':'A'}`}</button>`).join('')
      const map=view==='clusters'&&ClusterProjection.active(ctx)
      const central=map?ctx.tsneCentral:ctx.focusScale
      const custom=map?ctx.tsneRange:ctx.domains.x.join()!==Demo.layers[ctx.layer].x.join()||ctx.domains.y.join()!==Demo.layers[ctx.layer].y.join()
      const axis=Demo.real&&view==='clusters'?ClusterProjection.menu(ctx)+`<select id="point-scale" aria-label="Axis range" class="point-scale">
        <option value="all">Full axes</option>
        <option value="central" ${central?'selected':''}>Central 99%</option>
        <option disabled value="custom" ${!central&&custom?'selected':''}>Custom</option>
      </select><span id="visible-count"></span>`:''
      const sourceSide=view==='details'?Math.max(0,Samples.sourceSide(ctx)):Compare.legendSide(ctx)
      const prefix=ctx.runs.length===2?`<strong>${sourceSide?'B':'A'} / ${Demo.methods[ctx.runs[sourceSide]][0]}</strong>`:''
      return [prefix+legend+'<button data-state="all">All</button>',filter+axis+choose]
    }
    if (view==='relationships') return RelationView.tools(ctx)
    return ['','']
  }

  function sampleStats(ctx){
    const measure=axes(ctx)[ctx.query.metric]
    return ctx.results.map(({total,reference,background})=>{
      const {n,mean,median,sd}=total
      const role=!ctx.detailBase?'Sample':reference?'Source':ctx.detailBase.origin&&(ctx.layerMode||ctx.runs.length>1)?'Linked':'Selected'
      const note=reference?'Faded: unselected. ':background?'Gray: full sample. ':''
      const hint=`${note}${measure} for ${ctx.detailBase?'selected':'matching'} windows. SD requires at least 2 windows.`
      return `<div title="${hint}" class="${reference?'original':''}">
        <span>${role}<b>n = ${n}</b></span>
        <span>Mean<b>${fmt(mean,3)}</b></span>
        <span>Median<b>${fmt(median,3)}</b></span>
        <span>SD<b>${fmt(sd,3)}</b></span></div>`
    }).join('')
  }

  function methodStats(ctx,fn) {
    return ctx.results.map((result,i)=>`<span><b>${side(ctx,i)}</b>${fn(result,i)}</span>`).join('')
  }

  function distribution(ctx,split) {
    const from=split.from?'B':'A'
    const to=split.to?'B':'A'
    const size=`${from} / ${Demo.methods[ctx.runs[split.from]][0]} to ${to} / ${Demo.methods[ctx.runs[split.to]][0]}`
    const title=`${split.total.toLocaleString('en-US')} selected ${split.total===1?'window':'windows'} in ${from} across ${split.groups.length} cluster${split.groups.length===1?'':'s'} in ${to}`
    const groups=split.groups.map(({code,n,percent:p})=>({
      code,name:ctx.names[code],color:ctx.colors[code],width:p,count:n.toLocaleString('en-US'),
      share:p<.05?'<0.1%':p>99.95&&n<split.total?'>99.9%':percent(p)
    }))
    return {title,size,groups}
  }

  function splitPanel(ctx,split,outside) {
    const {title,size,groups}=distribution(ctx,split)
    const note=outside?` | ${outside.toLocaleString('en-US')} outside ${split.to?'B':'A'} view`:''
    const bar=groups.map(g=>`<span style="width:${g.width}%;background:${g.color}"></span>`).join('')
    const items=groups.map(g=>`<button data-cluster="${g.code}" title="Go to the next selected window in ${g.name}">${dot(g.color)}${g.name} <strong>${StudyUI.h(g.share)}</strong> <span>(${g.count})</span></button>`).join('')
    return `<div class="split-title" role="status"><b>${title}</b><span>${size}${note}</span></div>
      <div class="split-bar" aria-hidden="true">${bar}</div><div class="split-items">${items}</div>`
  }

  function finding(ctx) {
    const {rows,active,names,view,query:q}=ctx
    if (view==='clusters') {
      if(!rows.length)return 'No matching observations'
      if(active.labels[0]==null)return 'No state at this time'
      const n=rows.length
      const ids=Analysis.detailCodes(ctx)
      const focus=ctx.hidden.size===ids.length-1?ids.find(i=>!ctx.hidden.has(i)):active.labels[0]
      if(ctx.runs.length===2){
        return '<span class="description">Same window in both models</span>'+methodStats(ctx,({groups},i)=>{
          const c=active.labels[i]
          if(c==null)return '-'
          return `${names[c]} | ${groups[c].length}/${n} | <strong>${percent(groups[c].length*100/n)}</strong>`
        })
      }
      return `<span class="change">${names[focus]}</span>`+
        methodStats(ctx,({groups})=>`${groups[focus].length}/${n} | <strong>${percent(groups[focus].length*100/n)}</strong>`)
    }
    if (view==='details') {
      if (!ctx.results[0].valid) return '<strong>Minimum must be at most the maximum.</strong>'
      const hint=meaning(ctx.layer,q.metric)||(q.chart==='points'?'Line = mean':'')
      return methodStats(ctx,result=>`${result.items.length} / ${rows.length} windows`)+(hint?`<span class="change">${hint}</span>`:'')
    }
    if (view==='relationships') return RelationView.finding(ctx)
    return ''
  }
  return {reset,options,menu,dot,axes,measures,ordered,query,hint,sampleLabel,tools,sampleStats,distribution,splitPanel,finding,relations,fmt,signed,side}
})()

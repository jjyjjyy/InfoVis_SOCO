const Report = (() => {
  const {fmt,signed,dot,axes,side}=Summary
  function recordingTable(ctx) {
    const names=Demo.recordings.map((r,i)=>StudyUI.h(r.name||'R'+(i+1)))
    const headers=names.map((name,i)=>`<th scope="col">${name}<br>Mean (n)</th>${i?'<th scope="col">Change vs '+names[0]+'</th>':''}`).join('')
    const body=ctx.results.map(({groups},i)=>groups.filter(g=>g.n||!ctx.detailBase).map(g=>{
      const summary=Analysis.recordingSummary(g.items,ctx.query.metric,names.length)
      const cells=summary.map(({n,mean,change,first},ep)=>{
        const value=n?`<button data-time="${first}" title="Show the first contributing window">${fmt(mean,3)} (${n})</button>`:'- (0)'
        return `<td>${value}</td>${ep?'<td>'+signed(change,3)+'</td>':''}`
      }).join('')
      return `<tr><th scope="row">${side(ctx,i)}${dot(ctx.colors[g.code])}${g.name}</th>${cells}</tr>`
    }).join('')).join('')
    return `<p>n = valid windows. Change = mean minus ${names[0]} mean.</p>
      <div class="table-wrap"><table class="measure-table recording-table"><thead><tr><th>State</th>${headers}</tr></thead><tbody>${body}</tbody></table></div>`
  }

  function render(ctx) {
    const {view,names,query:q}=ctx
    if (view==='clusters') {
      const source=Compare.legendSide(ctx)
      return `<div class="section-head"><h2>Representative windows</h2><small>Nearest to each state center</small></div>`+
        ctx.results.map(({groups},sideIndex)=>`<div class="exemplars"><b>${Demo.methods[ctx.runs[sideIndex]][0]}</b>`+
          groups.map((group,i)=>{
            if(Demo.common&&!layers[ctx.layer].runNames.get(ctx.runs[sideIndex])?.has(layers[ctx.layer].stateIds[i]))return ''
            if (sideIndex===source&&ctx.hidden.has(i)) return ''
            const candidates=group.filter(r=>(!ctx.differences||r.differs)&&!ctx.hidden.has(r.labels[source]))
            const row=Compare.representative(candidates.map(r=>ObservationWindows.side(r,sideIndex)),ctx.scales)
            return `<button class="light" ${row?`data-time="${row.id}"`:'disabled'}>${dot(ctx.colors[i])}${names[i]} | ${row?`R${row.ep+1} ${row.a??row.i*Demo.step} s`:'-'}</button>`
          }).join('')+'</div>').join('')
    }
    if (view==='relationships') return RelationReport.render(ctx)
    const labels=axes(ctx)
    const byRecording=ctx.byRecording&&Demo.episodes>1
    const toggle=Demo.episodes>1?`<label><input type="checkbox" id="by-recording" ${byRecording?'checked':''}>By recording</label>`:''
    const head=`<div class="section-head"><h2>State statistics</h2><strong>${labels[q.metric]}</strong>${toggle}</div>`
    if(byRecording)return head+recordingTable(ctx)
    const speed={individual:'x',pair:'mean_speed',group:'y'}[ctx.layer]
    const fields=Demo.common?Object.keys(labels):[speed,'distance_traveled','max_speed','jitter']
    const extras=fields.filter(k=>k!==q.metric&&labels[k]).slice(0,4)
    const short={distance_traveled:'Path length',jitter:'Jitter',max_speed:'Max speed',mean_speed:'Mean speed'}
    const header=k=>(short[k]||labels[k].split(' (')[0])+'<br>Mean | '+Analysis.unit(labels[k])
    const columns=extras.map(k=>`<th><button data-measure="${k}" title="Show ${labels[k]} in the chart">${header(k)}</button></th>`).join('')
    const averages=g=>extras.map(k=>`<td>${fmt(Stats.mean(g.items.map(r=>r[k]).filter(Number.isFinite)),3)}</td>`).join('')
    return head+
      `<div class="table-wrap"><table class="measure-table"><thead><tr><th>State</th><th>Windows</th><th title="${labels[q.metric]}">${header(q.metric)}</th><th>Median</th><th title="Sample standard deviation requires at least 2 windows">SD</th>${columns}</tr></thead><tbody>`+
      ctx.results.map(({groups},i)=>groups.filter(g=>!ctx.detailBase||g.n).map(g=>`<tr><td><button data-group="${g.code}" data-side="${i}" title="${Demo.methods[ctx.runs[i]][0]}" ${g.n?'':'disabled'}>${side(ctx,i)}${dot(ctx.colors[g.code])}${g.name}</button></td><td>${g.n}</td><td>${fmt(g.mean,3)}</td><td>${fmt(g.median,3)}</td><td>${fmt(g.sd,3)}</td>${averages(g)}</tr>`).join('')).join('')+
      '</tbody></table></div>'
  }

  function pointStats(ctx) {
    const pts=ctx.points.map(id=>ctx.all[id])
    if(ctx.view!=='details' || !pts.length || ctx.query.chart!=='points') return ''
    const [a,b]=pts
    const key=ctx.query.metric
    const title=pts.map(r=>`R${r.ep+1} | ${r.a??r.i*Demo.step} s | ${fmt(r[key],3)} ${Analysis.unit(axes(ctx)[key])} (${fmt(r.x)}, ${fmt(r.y)})`).join(' -> ')
    const difference=!b||key==='x'||key==='y'?'':` | Change ${axes(ctx)[key]} ${(b[key]-a[key]).toFixed(3)}`
    if(!b) return `${title} | Shift-click another dot to compare`
    const reference=ctx.results.find(r=>r.reference)?.reference
    const scales=reference?Stats.scale(reference.items):ctx.scales
    return `${title}${difference} | Change ${axes(ctx).x} ${signed(b.x-a.x)} | Change ${axes(ctx).y} ${signed(b.y-a.y)} | Standardized distance ${fmt(Stats.distance(a,b,scales))}`
  }
  return {render,pointStats}
})()

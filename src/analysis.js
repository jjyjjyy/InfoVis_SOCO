const Analysis = (() => {
  const times = windows => Array.from(new Set(windows.map(r=>r.id))).sort((a,b)=>a-b)
  const limits = q => [q.low==='' ? -Infinity : Number(q.low),q.high==='' ? Infinity : Number(q.high)]
  const unit = axis => axis.split(' (')[1].slice(0,-1)

  const detailCodes=ctx=>Demo.common&&(ctx.view==='clusters'||ctx.runs.length===1)?
    StudySource.codes(ctx.layer,ctx.runs[Compare.legendSide(ctx)]):ctx.names.map((_,i)=>i)

  function detailItems(rows,q,side){
    const [low,high]=limits(q)
    return rows.filter(row=>Number.isFinite(row[q.metric])&&q.codes.includes(row.labels[side])&&row[q.metric]>=low&&row[q.metric]<=high)
  }

  function detailSample(ctx,side,rows,omitAbsent=false) {
    const {query:q,names}=ctx
    const values=side?rows.map(row=>ObservationWindows.side(row,side)):rows
    const items=detailItems(values,q,side)
    const present=omitAbsent&&new Set(rows.flatMap(row=>row.labels))
    const keep=Demo.common?new Set(StudySource.codes(ctx.layer,ctx.runs[side])):null
    const codes=q.codes.filter(code=>(!present||present.has(code))&&(!keep||keep.has(code)))
    const groups=codes.map(code=>{
      const samples=items.filter(r=>r.labels[side]===code)
      return {code,name:names[code],items:samples,...Stats.describe(samples.map(r=>r[q.metric]))}
    })
    return {groups,items}
  }

  function histogram(items,metric,[lo,hi]) {
    const bins=Array.from({length:10},()=>[])
    const step=(hi-lo)/bins.length
    for(const row of items){
      const bin=Math.floor((row[metric]-lo)/step)
      bins[Math.max(0,Math.min(bins.length-1,bin))].push(row)
    }
    return bins
  }

  function recordingSummary(items,metric,recordings) {
    const rows=Array.from({length:recordings},()=>({n:0,sum:0,first:null}))
    for(const item of items) {
      const row=rows[item.ep],value=item[metric]
      if(!row||!Number.isFinite(value))continue
      row.n++
      row.sum+=value
      if(!row.first||(item.a??item.i)<(row.first.a??row.first.i))row.first=item
    }
    const baseline=rows[0]?.n?rows[0].sum/rows[0].n:null
    return rows.map(({n,sum,first})=>{
      const mean=n?sum/n:null
      const change=mean==null||baseline==null?null:mean-baseline
      return {n,mean,change,first:first?.id}
    })
  }

  function details(ctx,side) {
    const q=ctx.query
    const {groups,items}=detailSample(ctx,side,ctx.rows,!!ctx.detailBase)
    const byCode=new Map(groups.map(g=>[g.code,g]))
    const [a,b]=q.contrast.map(code=>byCode.get(code))
    const pairs=Array.from({length:Demo.episodes},(_,ep)=>{
      const avg=g=>g ? Stats.mean(g.items.filter(r=>r.ep===ep).map(r=>r[q.metric])) : null
      return {ep,a:avg(a),b:avg(b)}
    })
    const total=Stats.describe(items.map(r=>r[q.metric]))
    const [low,high]=limits(q)
    return {groups,items,total,stats:Stats.paired(pairs),valid:low<=high}
  }

  function detailOrder(ctx) {
    const {query:q}=ctx
    const allowed=new Set(detailCodes(ctx))
    const codes=q.codes.filter(c=>allowed.has(c)).sort((a,b)=>a-b)
    if(q.sort==='state')return codes
    const items=detailItems(ctx.available||ctx.all,q,0)
    const scores=new Map(codes.map(code=>{
      const rows=items.filter(row=>row.labels[0]===code)
      return [code,q.sort==='count'?rows.length:Stats.mean(rows.map(r=>r[q.metric]))]
    }))
    const dir=q.sort==='asc'?1:-1
    return codes.sort((a,b)=>{
      const x=scores.get(a),y=scores.get(b)
      if(x==null||y==null)return Number(x==null)-Number(y==null)
      return dir*(x-y)
    })
  }

  function calculate(ctx) {
    const mod=SocoBuiltins.find(m=>m.key===ctx.view)
    const results=mod.calculate(ctx,{details,detailOrder,matrix:Compare.matrix})
    if(ctx.view==='details'){
      const source=ctx.detailBase?Samples.sourceSide(ctx):-1
      const narrowed=ctx.scope&&!ctx.pinned&&ctx.rows.length<ctx.all.length
      for(const [side,r] of results.entries()){
        if(side===source)r.reference=detailSample(ctx,side,Samples.sourceRows(ctx))
        else if(narrowed)r.background=detailSample(ctx,side,ctx.available||ctx.all)
      }
    }
    return results
  }
  return {calculate,recordingSummary,details,detailCodes,detailOrder,histogram,times,unit}
})()

function drawProfile(host,ctx,feature,groups,full){
  const bar=document.createElement('div'),pick=document.createElement('select'),csv=document.createElement('button')
  const query=document.createElement('button'),msg=document.createElement('div')
  msg.className='mod-caption'
  bar.className='mod-bar'
  pick.setAttribute('aria-label','Profile feature')
  ctx.data.features.forEach(f=>pick.add(new Option(f.feature_id.split('.').at(-1).replaceAll('_',' ')+(f.unit?' ('+f.unit+')':''),f.feature_id,false,f===feature)))
  pick.onchange=()=>ctx.session.save({feature:pick.value})
  csv.className=query.className='light'
  csv.textContent='CSV'
  csv.onclick=()=>ctx.exportRows('profile',['run','state','count',feature.feature_id,'unit'],
    groups.flatMap((g,i)=>g.map(r=>[ctx.methods[i].run_id,ctx.names[r.code],r.n,r.mean,feature.unit])))
  let sql=false
  query.textContent='Check profile'
  query.onclick=async()=>{
    if(!sql){
      const rows=ctx.data.query()
      const ok=checkProfile(rows,ctx.methods,feature.feature_id,groups)
      msg.textContent=ok?'Assignments, counts and means match the observations | '+rows.length+' windows':'The profile differs from the selected observations.'
      return
    }
    query.disabled=true
    msg.textContent='Reading local Parquet tables with DuckDB...'
    try{
      const db=await ctx.data.profile(feature.feature_id)
      const ok=db.every((group,i)=>group.length===groups[i].length&&group.every((r,j)=>{
        const a=groups[i][j]
        return r.code===a.code&&r.n===a.n&&Math.abs(r.mean-a.mean)<1e-6
      }))
      msg.textContent=ok?'DuckDB verified counts and means | '+ctx.scope.ids.length+' windows':'Data mismatch. Rebuild the database before comparing.'
    }catch(err){msg.textContent=err.message}
    finally{query.disabled=false}
  }
  bar.append(pick,csv,query)
  ctx.data.canQuery().then(ok=>{
    if(ctx.signal.aborted||!ok)return
    sql=true
    query.textContent='Check Parquet'
  })
  host.replaceChildren(bar,msg)
  const byTime=new Map()
  groups.forEach((list,i)=>{
    const title=document.createElement('strong'),rows=document.createElement('div')
    title.textContent=ctx.methods[i].name+' | '+ctx.scope.ids.length+' windows'
    rows.className='mod-rows'
    const byCode=new Map(list.map(r=>[r.code,r]))
    const baseline=full?.[i]
    const total=baseline?.reduce((sum,r)=>sum+r.n,0)
    if(baseline){
      title.textContent=`${ctx.methods[i].name} | State share | Gray: all ${total} windows | Blue: ${ctx.scope.ids.length} selected`
      rows.classList.add('sample-profile')
    }
    for(const base of baseline||list){
      const r=byCode.get(base.code)??{code:base.code,n:0,ids:[]}
      const b=document.createElement('button')
      b.className='light'
      b.disabled=!r.n
      const share=100*r.n/(ctx.scope.ids.length||1)
      b.textContent=ctx.names[r.code]+'   |   n = '+r.n+'   |   '+(r.n?r.mean.toFixed(3)+' '+feature.unit:'-')
      b.style.setProperty('--portion',share+'%')
      if(baseline){
        const all=100*base.n/total
        b.style.setProperty('--full-share',all+'%')
        b.title=`Selected: ${share.toFixed(1)}% | Full sample: ${all.toFixed(1)}% (n = ${base.n}) | Full mean: ${base.mean.toFixed(3)} ${feature.unit}`
      }
      b.classList.toggle('marked',r.ids.some(k=>ctx.selection.ids.has(k)))
      b.onclick=()=>ctx.selection.set(r.ids,ctx.methods[i].name+' | '+ctx.names[r.code])
      for(const id of r.ids){
        if(!byTime.has(id))byTime.set(id,[])
        byTime.get(id).push(b)
      }
      rows.append(b)
    }
    host.append(title,rows)
  })
  function locate(){
    for(const b of host.querySelectorAll('[aria-current]'))b.removeAttribute('aria-current')
    for(const b of byTime.get(ctx.time.id)||[])b.setAttribute('aria-current','true')
  }
  locate()
  ctx.events.subscribe('time',locate)
}

function profileByState(rows,methods,feature){
  return methods.map(m=>{
    const stats=new Map()
    for(const row of rows){
      const code=row.states[m.run_id]
      const entry=stats.get(code)||{code,n:0,sum:0,ids:[]}
      entry.n++
      entry.sum+=row.features[feature]
      entry.ids.push(row.id)
      stats.set(code,entry)
    }
    return [...stats.values()].sort((a,b)=>a.code-b.code).map(o=>({...o,mean:o.sum/o.n}))
  })
}

function drawProfile(host,ctx,feature,groups){
  const bar=document.createElement('div'),pick=document.createElement('select'),csv=document.createElement('button')
  const query=document.createElement('button'),msg=document.createElement('div')
  msg.className='mod-caption'
  bar.className='mod-bar'
  pick.setAttribute('aria-label','Profile feature')
  ctx.data.features.forEach(f=>pick.add(new Option(f.feature_id.split('.')[1].replaceAll('_',' ')+' ('+f.unit+')',f.feature_id,false,f===feature)))
  pick.onchange=()=>ctx.session.save({feature:pick.value})
  csv.className=query.className='light'
  csv.textContent='CSV'
  csv.onclick=()=>ctx.exportRows('profile',['run','state','count',feature.feature_id,'unit'],
    groups.flatMap((g,i)=>g.map(r=>[ctx.methods[i].run_id,ctx.names[r.code],r.n,r.mean,feature.unit])))
  query.textContent='Check Parquet'
  query.onclick=async()=>{
    query.disabled=true
    msg.textContent='Reading local Parquet tables with DuckDB…'
    try{
      const db=await ctx.data.profile(feature.feature_id)
      const ok=db.every((group,i)=>group.length===groups[i].length&&group.every((r,j)=>{
        const a=groups[i][j]
        return r.code===a.code&&r.n===a.n&&Math.abs(r.mean-a.mean)<1e-6
      }))
      msg.textContent=ok?'DuckDB verified counts and means · '+ctx.scope.ids.length+' windows':'Data mismatch. Rebuild the database before comparing.'
    }catch(err){msg.textContent=err.message}
    finally{query.disabled=false}
  }
  bar.append(pick,csv)
  ctx.data.canQuery().then(ok=>{
    if(ctx.signal.aborted)return
    if(ok)bar.append(query)
    else msg.textContent=location.protocol==='file:'?'Local observations · Open on localhost for SQL verification.':'Local observations · Parquet tables or engine not installed.'
  })
  host.replaceChildren(bar,msg)
  const byTime=new Map()
  groups.forEach((list,i)=>{
    const title=document.createElement('strong'),rows=document.createElement('div')
    title.textContent=ctx.methods[i].name+' · '+ctx.scope.ids.length+' windows'
    rows.className='mod-rows'
    for(const r of list){
      const b=document.createElement('button')
      b.className='light'
      b.textContent=ctx.names[r.code]+'   ·   n = '+r.n+'   ·   '+r.mean.toFixed(3)+' '+feature.unit
      b.style.setProperty('--portion',100*r.n/ctx.scope.ids.length+'%')
      b.classList.toggle('marked',r.ids.some(k=>ctx.selection.ids.has(k)))
      b.onclick=()=>ctx.selection.set(r.ids,ctx.methods[i].name+' · '+ctx.names[r.code])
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

export default {
  render(host,ctx){
    const f=ctx.data.features.find(f=>f.feature_id===ctx.session.settings.feature)||ctx.data.features[0]
    drawProfile(host,ctx,f,profileByState(ctx.data.query(),ctx.methods,f.feature_id))
  }
}

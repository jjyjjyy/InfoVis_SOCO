const SocoBuiltins=[{...{"id":"soco.clusters","name":"Cluster results & video","version":"1.0.0","sdk":"^1.0.0","description":"Explore the same observations in one or two models. Select points to inspect their movement.","type":"view","entry":"index.js","requires":{"data":["observations","cluster_assignments","features"],"layers":["individual","pair","group"]},"optional":{"data":["pose","video"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"key":"clusters","tab":"Cluster results & video","report":"Representative windows","chart":"scatter","title":"Cluster results & video","clips":{"title":"Cluster results & replay","tab":"Cluster results & replay"}},...({
  calculate(ctx,api){
    return ctx.runs.map((_,side)=>({groups:ctx.names.map((_,code)=>ctx.rows.filter(r=>r.labels[side]===code))}))
  }
})
},
{...{"id":"soco.details","name":"Cluster information","version":"1.0.0","sdk":"^1.0.0","description":"Inspect distributions and compare individual windows within each state.","type":"view","entry":"index.js","requires":{"data":["observations","cluster_assignments","features"],"layers":["individual","pair","group"]},"optional":{"data":["pose","video"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"key":"details","tab":"Cluster information","report":"Summary & statistics","chart":"details","title":"Cluster information"},...({
  calculate(ctx,api){
    const results=ctx.runs.map((_,side)=>api.details(ctx,side))
    const order=api.detailOrder(ctx)
    for(const r of results){
      r.axisCodes=order
      r.groups.sort((a,b)=>order.indexOf(a.code)-order.indexOf(b.code))
    }
    return results
  }
})
},
{...{"id":"soco.relationships","name":"Cluster relationships","version":"1.0.0","sdk":"^1.0.0","description":"Explore transitions, distance, similarity and cross-model assignments.","type":"view","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"optional":{"data":["pose","video"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"key":"relationships","tab":"Cluster relationships","report":"Relationship details","chart":"matrix","title":"Cluster relationships"},...({
  calculate(ctx,api){
    return ctx.runs.map((_,side)=>api.matrix(ctx,side))
  }
})
},
{...{"id":"soco.analysis","name":"Analysis","version":"1.0.0","sdk":"^1.0.0","description":"Open saved results or install a dashboard for a new question.","type":"view","entry":"index.js","requires":{"data":["observations","cluster_assignments","features"],"layers":["individual","pair","group"]},"optional":{"data":["pose","video"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"key":"analysis","tab":"Analysis","report":"Results","title":"Analysis"},...({
  dashboards(modules, count) {
    const available = item => item.result_type ? count(item.result_type) : 0
    return modules.slice().sort((a, b) => available(b) - available(a))
  }
})
},
{...{"id":"soco.profile","name":"State profile","version":"2.0.0","sdk":"^1.0.0","description":"Compare sample size and mean features across states. Check the results against the Parquet tables.","type":"tool","entry":"index.js","requires":{"data":["observations","cluster_assignments","features"],"layers":["individual","pair","group"]},"optional":{"data":["pose","video"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"owner":"details"},...(()=>{
function profileByState(rows,methods,feature){
  return methods.map(m=>{
    const stats=new Map()
    for(const row of rows){
      const code=row.states[m.run_id]
      if(code==null||!Number.isFinite(row.features[feature]))continue
      const entry=stats.get(code)||{code,n:0,sum:0,ids:[]}
      entry.n++
      entry.sum+=row.features[feature]
      entry.ids.push(row.id)
      stats.set(code,entry)
    }
    return [...stats.values()].sort((a,b)=>a.code-b.code).map(o=>({...o,mean:o.sum/o.n}))
  })
}

function checkProfile(rows,methods,feature,groups){
  return methods.every((method,i)=>{
    const included=new Map()
    for(const row of rows){
      if(row.states[method.run_id]!=null&&Number.isFinite(row.features[feature]))included.set(row.id,row)
    }
    const codes=new Set()
    for(const g of groups[i]){
      if(codes.has(g.code)||!g.n||g.ids.length!==g.n)return false
      codes.add(g.code)
      let sum=0
      for(const id of g.ids){
        const row=included.get(id)
        if(!row||row.states[method.run_id]!==g.code)return false
        sum+=row.features[feature]
        included.delete(id)
      }
      if(!Number.isFinite(g.mean)||Math.abs(sum/g.n-g.mean)>=1e-6)return false
    }
    return !included.size
  })
}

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

return {
  render(host,ctx){
    const f=ctx.data.features.find(f=>f.feature_id===ctx.session.settings.feature)||ctx.data.features[0]
    const summarize=rows=>profileByState(rows,ctx.methods,f.feature_id)
    const full=ctx.scope.compareFull?summarize(ctx.data.query({ids:null})):null
    drawProfile(host,ctx,f,summarize(ctx.data.query()),full)
  }
}

})()},
{...{"id":"soco.review","name":"Skeleton replay","version":"1.0.0","sdk":"^1.0.0","description":"Inspect synchronized keypoints and motion trails. Video is optional.","type":"media","entry":"index.js","requires":{"data":["pose"],"layers":["individual","pair","group"]},"optional":{"data":["video"]},"capabilities":{"selection":true,"timeSync":true,"compare":false,"export":[]},"key":"review","tab":"Skeleton","report":"","chart":null,"title":"Video & skeleton"},...({
  draw(ctx,pose){
    return pose.scene(ctx,ctx.time)
  }
})
},
{...{"id":"soco.spatial","name":"Spatial occupancy","version":"2.0.0","sdk":"^1.0.0","description":"Map the midpoint position of each window. Select an arena cell to review the matching moments.","type":"tool","entry":"index.js","requires":{"data":["pose","observations"],"layers":["individual","pair","group"]},"optional":{"data":["pose","video"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"owner":"details"},...(()=>{
function occupancy(rows,n,position,methods,codes){
  const grids=methods.map(()=>Array.from({length:n*n},()=>[]))
  let missing=0
  for(const r of rows){
    const p=position(r.id)
    if(!p||p.some(x=>!Number.isFinite(x)||x<0||x>1)){missing++;continue}
    const [x,y]=p.map(x=>Math.min(n-1,Math.floor(x*n)))
    methods.forEach((m,i)=>{
      if(codes?.[i]==null||r.states[m.run_id]===codes[i])grids[i][y*n+x].push(r.id)
    })
  }
  return {grids,missing}
}

function drawArena(host,ctx,rows,n,full){
  const settings=ctx.session.settings
  const key=m=>ctx.layer+'#'+m.run_id
  const labels=ctx.methods.map(m=>{
    const code=settings.codes?.[key(m)]
    return Number.isInteger(code)&&ctx.names[code]?code:null
  })
  const shared=labels.every(code=>code==null)
  const methods=shared?ctx.methods.slice(0,1):ctx.methods
  const measure=sample=>occupancy(sample,n,ctx.data.position,methods,labels)
  const {grids,missing}=measure(rows)
  const background=full?measure(full).grids:null
  const lengths=new Map((full||rows).map(r=>[r.id,r.end_us-r.start_us]))
  const seconds=ids=>ids.reduce((sum,id)=>sum+lengths.get(id),0)/1e6
  const peak=Math.max(...(background||grids).flat().map(seconds))||1
  const bar=document.createElement('div')
  bar.className='mod-bar'
  const list=(name,values,current,change)=>{
    const sel=document.createElement('select')
    sel.setAttribute('aria-label',name)
    values.forEach(([id,text])=>sel.add(new Option(text,String(id),false,current===id)))
    sel.onchange=()=>change(+sel.value)
    return sel
  }
  const csv=document.createElement('button')
  csv.className='light'
  csv.textContent='CSV'
  csv.onclick=()=>ctx.exportRows('occupancy',['recording','state','series','x_bin','y_bin','grid','windows','seconds'],
    grids.flatMap((grid,i)=>grid.map((cell,k)=>[ctx.data.recordings[ctx.time.ep].name,ctx.names[labels[i]]??'All',
      shared?'All':methods[i].name,k%n+1,Math.floor(k/n)+1,n,cell.length,seconds(cell)])))
  bar.append(list('Grid size',[6,10,14].map(x=>[x,x+' x '+x]),n,v=>ctx.session.save({...settings,grid:v})))
  ctx.methods.forEach((method,i)=>{
    const caption=document.createElement('label')
    caption.textContent=method.name
    const states=[[-1,'All states'],...ctx.names.map((s,i)=>[i,s])]
    caption.append(list(method.name+' state',states,labels[i]??-1,v=>ctx.session.save({grid:n,codes:{...settings.codes,[key(method)]:v}})))
    bar.append(caption)
  })
  bar.append(csv)
  const samples=document.createElement('div')
  samples.className='mod-caption'
  samples.textContent=ctx.data.recordings[ctx.time.ep].name+' | '+rows.length+' windows | '+(ctx.data.hasPositionColumns?'Recorded position':(ctx.layer==='individual'?'Body position':'Centroid')+' at midpoint')+(missing?' | '+missing+' missing or outside arena':'')
  const maps=document.createElement('div')
  maps.className='mod-maps'
  const byTime=new Map()
  grids.forEach((grid,i)=>{
    const box=document.createElement('div'),canvas=document.createElement('div'),title=document.createElement('strong')
    const total=seconds(grid.flat())
    title.textContent=(shared?'All states':methods[i].name+' | '+(ctx.names[labels[i]]??'All states'))+' | '+total+' s'
    canvas.className='mod-arena'
    const baseline=background?.[i]
    const fullCount=baseline&&seconds(baseline.flat())
    if(baseline)canvas.classList.add('sample-map')
    canvas.style.gridTemplateColumns='repeat('+n+',1fr)'
    grid.forEach((cell,k)=>{
      const b=document.createElement('button')
      const sec=seconds(cell)
      b.title='X '+(k%n+1)+' | Y '+(1+Math.floor(k/n))+' | '+sec+' s | '+(100*sec/(total||1)).toFixed(1)+'%'
      if(baseline){
        const count=seconds(baseline[k])
        b.style.setProperty('--full-coverage',Math.sqrt(count/peak)*100+'%')
        b.title+=` | Full clip: ${count} s | ${(100*count/(fullCount||1)).toFixed(1)}%`
      }
      b.setAttribute('aria-label',b.title)
      b.disabled=!cell.length
      b.style.setProperty('--coverage',Math.sqrt(sec/peak)*100+'%')
      b.classList.toggle('marked',!baseline&&cell.some(id=>ctx.selection.ids.has(id)))
      b.onclick=()=>ctx.selection.set(cell,'Spatial occupancy')
      for(const id of cell){
        if(!byTime.has(id))byTime.set(id,[])
        byTime.get(id).push(b)
      }
      canvas.append(b)
    })
    const cap=document.createElement('small')
    cap.textContent='X ->   Y (down)    |    0 to '+peak+' s per cell'
    if(baseline)cap.textContent+=' | Gray: full clip | Blue: selected'
    box.append(title,canvas,cap)
    maps.append(box)
  })
  host.replaceChildren(bar,samples,maps)
  function locate(){
    for(const b of maps.querySelectorAll('[aria-current]'))b.removeAttribute('aria-current')
    for(const b of byTime.get(ctx.time.id)||[])b.setAttribute('aria-current','true')
  }
  locate()
  ctx.events.subscribe('time',locate)
}

return {
  render(host,ctx){
    const {grid}=ctx.session.settings
    const rows=ctx.data.query({ep:ctx.time.ep})
    const full=ctx.scope.compareFull?ctx.data.query({ep:ctx.time.ep,ids:null}):null
    const first=(full||rows)[0]
    if(!first){host.textContent='No windows in this recording. Choose a recording in the sample.';return}
    const draw=()=>drawArena(host,ctx,rows,[6,10,14].includes(grid)?grid:10,full)
    if(ctx.data.hasPositionColumns||ctx.data.position(first.id)){draw();return}
    host.textContent='Loading pose coordinates...'
    ctx.events.subscribe('pose',()=>{
      if(ctx.data.position(first.id))draw()
      else host.textContent='No pose coordinates available for this clip.'
    })
  }
}

})()},
{...{"id":"soco.transitions","name":"Transition list","version":"2.0.0","sdk":"^1.0.0","description":"Select a transition and see how the other model labels those exact times. Jump to any occurrence.","type":"tool","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"optional":{"data":["pose","video"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"owner":"relationships"},...(()=>{
function transitions(rows,keys,allowed){
  const groups=new Map()
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    if(a.ep!==b.ep||a.entity_id!==b.entity_id||a.end_us!==b.start_us||allowed&&!allowed.has(a.id))continue
    const labels=keys.map(key=>[a.states[key],b.states[key]])
    const code=labels[0].join('-')
    if(!groups.has(code))groups.set(code,[])
    groups.get(code).push({a:a.id,b:b.id,labels,name:b.recording_name,ep:b.ep,t:b.start_us})
  }
  return [...groups].sort((a,b)=>b[1].length-a[1].length)
}
function outcomes(events){
  const byCode=new Map()
  for(const e of events){
    const k=e.labels.at(-1).join('-')
    if(!byCode.has(k))byCode.set(k,[])
    byCode.get(k).push(e)
  }
  return [...byCode].sort((a,b)=>b[1].length-a[1].length)
}

function drawChanges(host,ctx,groups){
  if(!groups.length){host.textContent='No consecutive windows in this sample.';return}
  const opts=ctx.session.settings
  const key=ctx.layer+'#'+ctx.methods[0].run_id
  const current=groups.find(g=>g[0]===opts.codes?.[key])||groups.find(g=>{const [a,b]=g[0].split('-');return a!==b})||groups[0]
  const linked=ctx.transition?.source!=null
  const mixed=linked&&groups.length>1
  const [code,events]=mixed?['selected',groups.flatMap(g=>g[1]).sort((a,b)=>a.a-b.a)]:current
  const both=ctx.methods.length===2
  const label=c=>c==='selected'?'Selected transitions':c.split('-').map(v=>ctx.names[+v]).join(' -> ')
  const dist=outcomes(events)
  const time=e=>e.name+' | '+((e.t-ctx.data.recordings[e.ep].origin_us)/1e6)+' s'
  const choose=cases=>ctx.selection.set(cases.flatMap(e=>[e.a,e.b]),label(code)+' | '+cases.length+' boundaries',cases.map(e=>e.a))
  const sel=document.createElement('select')
  sel.setAttribute('aria-label','Source transition')
  for(const [k,cases] of groups)sel.add(new Option(label(k)+' ('+cases.length+')',k,false,k===code))
  if(mixed)sel.add(new Option(label(code)+' ('+events.length+')',code,false,true))
  sel.disabled=linked
  sel.onchange=()=>ctx.session.save({codes:{...opts.codes,[key]:sel.value}})
  const bar=document.createElement('div')
  bar.className='mod-bar'
  const action=(name,fn)=>{
    const b=document.createElement('button')
    b.textContent=name
    b.className='light'
    b.onclick=fn
    return b
  }
  const download=()=>ctx.exportRows('transitions',['recording','boundary_us',...ctx.methods.flatMap(m=>[m.name+' previous',m.name+' next'])],
    events.map(e=>[e.name,e.t,...e.labels.flatMap(p=>p.map(x=>ctx.names[x]))]))
  bar.append(sel,linked?action('Clear matrix selection',ctx.selection.clear):action('Select times',()=>choose(events)),action('CSV',download))
  const heading=document.createElement('div')
  heading.className='mod-caption'
  heading.textContent=ctx.methods.map(m=>m.name).join(' -> ')+' | '+events.length+' transitions'
  const target=document.createElement('div')
  target.className='mod-rows'
  function renderList(){
    target.replaceChildren(...events.map(e=>{
      const b=action(time(e),()=>ctx.transition?ctx.transition.review(e.a):ctx.time.seek(e.b))
      const result=document.createElement('span')
      result.textContent=mixed?e.labels.map(pair=>label(pair.join('-'))).join(' / '):label(e.labels.at(-1).join('-'))
      b.append(result)
      b.dataset.moment=e.b
      b.classList.toggle('marked',ctx.selection.edges?ctx.selection.edges.has(e.a):ctx.selection.ids.has(e.a)&&ctx.selection.ids.has(e.b))
      return b
    }))
  }
  bar.append(heading)
  const columns=document.createElement('div')
  columns.className='mod-columns'
  function column(title,rows){
    const div=document.createElement('div'),header=document.createElement('small')
    header.textContent=title
    div.append(header,rows)
    columns.append(div)
  }
  host.replaceChildren(bar,columns)
  if(both){
    const summary=document.createElement('div')
    summary.className='mod-rows'
    for(const [key,cases] of dist){
      const percent=cases.length/events.length*100
      const b=action(label(key),()=>linked?ctx.transition.filter(key):choose(cases))
      const amount=document.createElement('span')
      amount.textContent=cases.length+' / '+events.length+'  ('+percent.toFixed(1)+'%)'
      b.append(amount)
      b.style.setProperty('--portion',percent+'%')
      summary.append(b)
    }
    column(ctx.methods[1].name+' | Share of transitions',summary)
  }
  renderList()
  column((ctx.transition?'Review clip | ':'Jump to time | ')+(mixed?ctx.methods.map(m=>m.name).join(' / '):ctx.methods.at(-1).name),target)
}

return {
  render(host,ctx){
    const source=ctx.transition?.source
    const methods=source===1?ctx.methods.slice().reverse():ctx.methods
    const edges=source==null?ctx.scope.edges:ctx.selection.edges
    const groups=transitions(ctx.data.query(),methods.map(m=>m.run_id),edges)
    drawChanges(host,{...ctx,methods},groups)
    const highlight=id=>{
      host.querySelector('[aria-current]')?.removeAttribute('aria-current')
      host.querySelector('[data-moment="'+id+'"]')?.setAttribute('aria-current','true')
    }
    highlight(ctx.time.id)
    ctx.events.subscribe('time',()=>highlight(ctx.time.id))
  }
}

})()}]
const SocoCatalog=[{"id":"soco.conditions","name":"Condition comparison","version":"1.4.0","minimum_version":"1.4.0","sdk":"^1.0.0","description":"Compare behavior across conditions, inspect pairwise tests and review saved estimates.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"question":"How do behavior and movement differ across conditions?","result_type":"comparison","sha256":"aa96742ed1837980c0b74a8e10ddc09dfe0f49dc0d59f4fbe713a62a93eb7326","url":"registry/packages/conditions/1.4.0/index.js","bytes":2380,"history":[{"id":"soco.conditions","name":"Condition comparison","version":"1.3.0","minimum_version":"1.3.0","sdk":"^1.0.0","description":"Explore saved effects, uncertainty and the original intervals for each comparison.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"question":"How do behavior and movement differ across conditions?","result_type":"comparison","sha256":"8645f13ecc9726b8a56624d3f8eccc61344d9099d8e4c9a6407f2566e7f12d3f","url":"registry/packages/conditions/1.3.0/index.js","bytes":2176},{"id":"soco.conditions","name":"Condition comparison","version":"1.2.0","sdk":"^1.0.0","description":"Explore saved effects, uncertainty and the original intervals for each comparison.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"question":"How do behavior and movement differ across conditions?","result_type":"comparison","sha256":"c8b01efb068ccde82ab6d6613e24df1452017fe1d847e8b1c3bda8ccfa4c185e","url":"registry/packages/conditions/1.2.0/index.js","bytes":2332},{"id":"soco.conditions","name":"Condition comparison","version":"1.1.0","sdk":"^1.0.0","description":"Compare early and late periods or rank groups using state occupancy, movement and measured features.","clips":{"name":"Clip comparison","description":"Compare the same feature or state share in two clips. Inspect the difference between B and A.","question":"How do the same features differ between clips A and B?"},"type":"panel","entry":"index.js","requires":{"data":["observations","cluster_assignments","features"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"question":"How do movement and state occupancy differ between periods or ranks?","sha256":"094e5472398a14538e20708c91c58b186ba98da3d0d7018cf366f49185181c29","url":"registry/packages/conditions/1.1.0/index.js","bytes":1429},{"id":"soco.conditions","name":"Condition comparison","version":"1.0.0","sdk":"^1.0.0","description":"Compare early and late periods or rank groups using state occupancy, movement and measured features.","clips":{"name":"Clip comparison","description":"Compare the same feature or state share in two ten-minute OFT clips. Inspect the difference between B and A.","question":"How do the same features differ between clips A and B?"},"type":"panel","entry":"index.js","requires":{"data":["observations","cluster_assignments","features"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["png","svg"]},"question":"How do movement and state occupancy differ between periods or ranks?","sha256":"56e758b61cff70643ea80b4f93b5fe2a47fd76d5a4190c497b72806965469b47","url":"registry/packages/conditions/1.0.0/index.js","bytes":1441}]},{"id":"soco.quick","name":"Quick analysis","version":"1.3.0","minimum_version":"1.3.0","sdk":"^1.0.0","description":"Optional browser calculations for custom groups, time intervals and quick prediction checks.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"question":"Explore new labels without changing saved results.","sources":["labels.js","results.js","chart.js","index.js"],"shared":["predict","exchange"],"sha256":"75a869ca57958e2ee6989d97759fc9323b381e0b4d30d7341ec4f52dbe548a7b","url":"registry/packages/quick/1.3.0/index.js","bytes":35131,"history":[{"id":"soco.quick","name":"Quick analysis","version":"1.2.0","minimum_version":"1.2.0","sdk":"^1.0.0","description":"Optional browser calculations for custom groups, time intervals and quick prediction checks.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"question":"Explore new labels without changing saved results.","sources":["labels.js","results.js","chart.js","index.js"],"shared":["predict","exchange"],"sha256":"4a014c0a9fac52b9bb22cefe31d9366ac325d4bf9890868ee8808748fbf3b8e5","url":"registry/packages/quick/1.2.0/index.js","bytes":36139},{"id":"soco.quick","name":"Quick analysis","version":"1.1.0","sdk":"^1.0.0","description":"Optional browser calculations for custom groups, time intervals and quick prediction checks.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"question":"Explore new labels without changing saved results.","sources":["labels.js","results.js","chart.js","index.js"],"shared":["predict","exchange"],"sha256":"695b0de9941d450079af8079b1dddd5f8a3b8865175517508d25b3338d85e079","url":"registry/packages/quick/1.1.0/index.js","bytes":36163},{"id":"soco.quick","name":"Quick analysis","version":"1.0.0","sdk":"^1.0.0","description":"Optional browser calculations for custom groups, time intervals and quick prediction checks.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"question":"Explore new labels without changing saved results.","sha256":"e9ab43c1d98dcb105a8a98eb010be0624d14dc6eaa9e865636a2bd1dfed4ce10","url":"registry/packages/quick/1.0.0/index.js","bytes":281}]},{"id":"soco.signals","name":"Signal analysis","version":"1.2.1","minimum_version":"1.2.0","sdk":"^1.0.0","description":"Signals by behavior state and onset.","type":"dashboard","placeholder":true,"entry":"index.js","requires":{"data":[],"layers":["individual","pair","group"]},"capabilities":{"selection":false,"timeSync":false,"compare":false,"export":[]},"question":"Signals by behavior state and onset.","sha256":"5e9c6746324d23574af088bfc713dd4b2ec6568293bf8b7adb91aecdd913f0b5","url":"registry/packages/signals/1.2.1/index.js","bytes":185,"history":[{"id":"soco.signals","name":"Signal analysis","version":"1.2.0","minimum_version":"1.2.0","sdk":"^1.0.0","description":"Signal analysis is not available yet.","type":"dashboard","placeholder":true,"entry":"index.js","requires":{"data":[],"layers":["individual","pair","group"]},"capabilities":{"selection":false,"timeSync":false,"compare":false,"export":[]},"question":"Signal analysis is not available yet.","sha256":"2f73725b0f5626e0fae2accb775cfa53d35a96881f5a510c9f9f4cf51b5cddab","url":"registry/packages/signals/1.2.0/index.js","bytes":207},{"id":"soco.signals","name":"Signal analysis","version":"1.1.0","sdk":"^1.0.0","description":"Compare signals across behavior clusters and align them to the onset of a chosen state or sequence.","type":"panel","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"optional":{"data":["signals"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"question":"How does a recorded signal vary by cluster or around a behavior onset?","sha256":"1f9585220b830d25f3402171ff08974ab4e155d25a74376d16d50cbc61f58c30","url":"registry/packages/signals/1.1.0/index.js","bytes":16460},{"id":"soco.signals","name":"Signal analysis","version":"1.0.0","sdk":"^1.0.0","description":"Compare signals across behavior clusters and align them to the onset of a chosen state or sequence.","type":"panel","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"optional":{"data":["signals"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv"]},"question":"How does a recorded signal vary by cluster or around a behavior onset?","sha256":"fcc732a1f49309fadb5747cb3bd565e64f04e437d9d1538c7e73225f4f28f8f6","url":"registry/packages/signals/1.0.0/index.js","bytes":16474}]},{"id":"soco.video","name":"Behavior prediction","version":"1.3.0","minimum_version":"1.3.0","sdk":"^1.0.0","description":"Inspect saved predictions, held-out accuracy, confusion matrices and linked behavior clips.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv","svg","png"]},"question":"Which clips did the model classify correctly?","result_type":"classification","sha256":"c8e6c09a5cc69ca2b324d9aa0fdf2860bd3b8ec247e9d1134e057b55abf41572","url":"registry/packages/video/1.3.0/index.js","bytes":1799,"history":[{"id":"soco.video","name":"Behavior prediction","version":"1.2.0","sdk":"^1.0.0","description":"Inspect saved predictions, held-out accuracy, confusion matrices and linked behavior clips.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv","svg","png"]},"question":"Which clips did the model classify correctly?","result_type":"classification","sha256":"d87417e9a264e5e56c7c42e12e0d89142878d693bb2fa89a0666b474c20c79e3","url":"registry/packages/video/1.2.0/index.js","bytes":2246},{"id":"soco.video","name":"Video comparison","version":"1.1.0","sdk":"^1.0.0","description":"Compare behavior composition over time and predict which video each clip came from using its sequence of cluster labels.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv","svg","png"]},"question":"Can the behavior in a short clip distinguish video A from video B?","sha256":"e07aad58a794d00dc650f27a3f303ca8b2d17445a19dfdb94d2bd0ca02552efe","url":"registry/packages/video/1.1.0/index.js","bytes":21141},{"id":"soco.video","name":"Video comparison","version":"1.0.1","sdk":"^1.0.0","description":"Compare behavior composition over time and predict which video each clip came from using its sequence of cluster labels.","type":"dashboard","entry":"index.js","requires":{"data":["observations","cluster_assignments"],"layers":["individual","pair","group"]},"capabilities":{"selection":true,"timeSync":true,"compare":true,"export":["csv","svg","png"]},"question":"Can the behavior in a short clip distinguish video A from video B?","sha256":"2841cfaa5207cc3e16c9ee9024032c9e46b74e093225410061d7adbd502a69ee","url":"registry/packages/video/1.0.1/index.js","bytes":21177}]}]

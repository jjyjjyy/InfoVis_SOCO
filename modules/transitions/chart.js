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

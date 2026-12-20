function transitions(rows,keys,allowed){
  const groups=new Map()
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    if(a.entity_id!==b.entity_id||a.end_us!==b.start_us||allowed&&!allowed.has(a.id))continue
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
  const [code,events]=current
  const both=ctx.methods.length===2
  const label=c=>c.split('-').map(v=>ctx.names[+v]).join(' → ')
  const dist=outcomes(events)
  const time=e=>e.name+' · '+((e.t-ctx.data.recordings[e.ep].origin_us)/1e6)+' s'
  const choose=cases=>ctx.selection.set(cases.flatMap(e=>[e.a,e.b]),label(code)+' · '+cases.length+' boundaries',cases.map(e=>e.a))
  const sel=document.createElement('select')
  sel.setAttribute('aria-label','Source transition')
  for(const [k,cases] of groups)sel.add(new Option(label(k)+' ('+cases.length+')',k,false,k===code))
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
  bar.append(sel,action('Select times',()=>choose(events)),action('CSV',download))
  const heading=document.createElement('div')
  heading.className='mod-caption'
  heading.textContent=ctx.methods.map(m=>m.name).join(' → ')+' · '+events.length+' transitions'
  const target=document.createElement('div')
  target.className='mod-rows'
  function renderList(){
    target.replaceChildren(...events.map(e=>{
      const b=action(time(e),()=>ctx.time.seek(e.b))
      const result=document.createElement('span')
      result.textContent=label(e.labels.at(-1).join('-'))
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
      const b=action(label(key),()=>choose(cases))
      const amount=document.createElement('span')
      amount.textContent=cases.length+' / '+events.length+'  ('+percent.toFixed(1)+'%)'
      b.append(amount)
      b.style.setProperty('--portion',percent+'%')
      summary.append(b)
    }
    column(ctx.methods[1].name+' · Share of transitions',summary)
  }
  renderList()
  column('Jump to time · '+ctx.methods.at(-1).name,target)
}

export default {
  render(host,ctx){
    const groups=transitions(ctx.data.query(),ctx.methods.map(m=>m.run_id),ctx.scope.edges)
    drawChanges(host,ctx,groups)
    const highlight=id=>{
      host.querySelector('[aria-current]')?.removeAttribute('aria-current')
      host.querySelector('[data-moment="'+id+'"]')?.setAttribute('aria-current','true')
    }
    highlight(ctx.time.id)
    ctx.events.subscribe('time',()=>highlight(ctx.time.id))
  }
}

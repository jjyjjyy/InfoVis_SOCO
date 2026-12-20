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

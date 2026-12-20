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

function drawArena(host,ctx,rows,n){
  const settings=ctx.session.settings
  const key=m=>ctx.layer+'#'+m.run_id
  const labels=ctx.methods.map(m=>{
    const code=settings.codes?.[key(m)]
    return Number.isInteger(code)&&ctx.names[code]?code:null
  })
  const shared=labels.every(code=>code==null)
  const methods=shared?ctx.methods.slice(0,1):ctx.methods
  const {grids,missing}=occupancy(rows,n,ctx.data.position,methods,labels)
  const peak=Math.max(1,...grids.flat().map(a=>a.length))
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
      shared?'All':methods[i].name,k%n+1,Math.floor(k/n)+1,n,cell.length,cell.length*ctx.data.step])))
  bar.append(list('Grid size',[6,10,14].map(x=>[x,x+' × '+x]),n,v=>ctx.session.save({...settings,grid:v})))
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
  samples.textContent=ctx.data.recordings[ctx.time.ep].name+' · '+rows.length+' windows · '+(ctx.layer==='individual'?'Body position':'Centroid')+' at midpoint'+(missing?' · '+missing+' missing or outside arena':'')
  const maps=document.createElement('div')
  maps.className='mod-maps'
  const byTime=new Map()
  grids.forEach((grid,i)=>{
    const box=document.createElement('div'),canvas=document.createElement('div'),title=document.createElement('strong')
    const total=grid.reduce((a,b)=>a+b.length,0)
    title.textContent=(shared?'All states':methods[i].name+' · '+(ctx.names[labels[i]]??'All states'))+' · '+total*ctx.data.step+' s'
    canvas.className='mod-arena'
    canvas.style.gridTemplateColumns='repeat('+n+',1fr)'
    grid.forEach((cell,k)=>{
      const b=document.createElement('button')
      const sec=cell.length*ctx.data.step
      b.title='X '+(k%n+1)+' · Y '+(1+Math.floor(k/n))+' · '+sec+' s · '+(100*cell.length/(total||1)).toFixed(1)+'%'
      b.setAttribute('aria-label',b.title)
      b.disabled=!cell.length
      b.style.setProperty('--coverage',Math.sqrt(cell.length/peak)*100+'%')
      b.classList.toggle('marked',cell.some(id=>ctx.selection.ids.has(id)))
      b.onclick=()=>ctx.selection.set(cell,'Spatial occupancy')
      for(const id of cell){
        if(!byTime.has(id))byTime.set(id,[])
        byTime.get(id).push(b)
      }
      canvas.append(b)
    })
    const cap=document.createElement('small')
    cap.textContent='X →   Y ↓    ·    0 to '+peak*ctx.data.step+' s per cell'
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

export default {
  render(host,ctx){
    const {grid}=ctx.session.settings
    const rows=ctx.data.query({ep:ctx.time.ep})
    if(!rows.length){host.textContent='No windows in this recording. Choose a recording in the sample.';return}
    const draw=()=>drawArena(host,ctx,rows,[6,10,14].includes(grid)?grid:10)
    if(ctx.data.position(rows[0].id)){draw();return}
    host.textContent='Loading pose coordinates…'
    ctx.events.subscribe('pose',()=>{
      if(ctx.data.position(rows[0].id))draw()
      else host.textContent='No pose coordinates available for this clip.'
    })
  }
}

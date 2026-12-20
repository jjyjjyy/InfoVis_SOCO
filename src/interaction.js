function chartNavigation(node,current,refresh,select,controls) {
  const tip=document.getElementById('tip')
  let drag=null
  const point=e=>{
    const box=node.getBoundingClientRect()
    return [e.clientX-box.left,e.clientY-box.top]
  }
  function inside(p,[x,y]){
    return x>=p.left&&x<=p.left+p.width&&y>=p.top&&y<=p.top+p.height
  }
  function nearest(plot,e){
    if(!plot?.describe||e.target.dataset.axis)return
    const [x,y]=point(e)
    let best=30,result
    for(const p of plot.visible){
      const d=(p.x-x)**2+(p.y-y)**2
      if(d<best){best=d;result=p}
    }
    return result
  }
  function cancel(){
    drag?.shape?.remove()
    drag=null
    tip.hidden=true
    node.classList.remove('panning')
  }
  function escape(e){
    if(e.key!=='Escape')return
    e.stopPropagation()
    cancel()
    document.removeEventListener('keydown',escape,true)
  }
  function finish(){
    cancel()
    document.removeEventListener('keydown',escape,true)
  }
  function preview(d,path){
    const lasso=d.mode==='lasso'
    if(!d.shape){
      const shape=document.createElementNS('http://www.w3.org/2000/svg',lasso?'path':'rect')
      shape.classList.add('brush')
      shape.setAttribute('fill-rule','evenodd')
      d.shape=shape
    }
    const svg=node.querySelector('svg')
    if(!svg)return
    if(!d.shape.isConnected)svg.append(d.shape)
    const [sx,sy]=d.start
    const p=d.plot
    const bound=([x,y])=>[Navigation.clamp(x,p.left,p.left+p.width),Navigation.clamp(y,p.top,p.top+p.height)]
    if(lasso){
      for(const pos of path){
        const [x,y]=bound(pos),prev=d.path.at(-1)
        if(Math.hypot(prev[0]-x,prev[1]-y)>=1.5)d.path.push([x,y])
      }
      d.shape.setAttribute('d','M'+d.path.join('L')+'Z')
    }else{
      const [x,y]=bound(path.at(-1))
      d.path=[d.start,[x,y]]
      const bounds=d.mode==='zoom'&&!p.domains.x?[p.left,Math.min(sy,y),p.width,Math.abs(y-sy)]:
        [Math.min(sx,x),Math.min(sy,y),Math.abs(x-sx),Math.abs(y-sy)]
      bounds.forEach((v,i)=>d.shape.setAttribute(['x','y','width','height'][i],v))
    }
  }
  node.addEventListener('wheel',e=>{
    const p=current()
    if(!p||drag||e.ctrlKey||e.metaKey||!e.deltaY)return
    const start=point(e),axis=e.target.dataset.axis
    if(!axis&&!inside(p,start))return
    e.preventDefault()
    tip.hidden=true
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?250:1)
    const factor=Math.exp(Navigation.clamp(pixels,-300,300)*.0022)
    refresh(Navigation.change(p,start,start,'scale',axis,factor))
  },{passive:false})
  node.addEventListener('pointerdown',e=>{
    if(drag||e.button!==0&&e.button!==1)return
    const plot=current()
    const axis=e.target.dataset.axis
    const start=point(e)
    const mode=axis?'axis':e.button===1?'pan':controls.mode()
    if(plot&&!axis&&!inside(plot,start)&&!e.target.dataset.items)return
    if(e.button===1)e.preventDefault()
    drag={id:e.pointerId,start,plot,axis,mode,path:[start],element:e.target,near:nearest(plot,e),moved:false}
    document.addEventListener('keydown',escape,true)
    node.setPointerCapture(e.pointerId)
  })
  node.addEventListener('pointermove',e=>{
    if(!drag){
      const plot=current()
      const p=nearest(plot,e)
      const text=p?plot.describe(p):e.target.dataset.tip
      tip.hidden=!text
      if(text){
        tip.textContent=text
        tip.style.left=`${Math.min(innerWidth-tip.offsetWidth-8,e.clientX+14)}px`
        tip.style.top=`${Math.min(innerHeight-tip.offsetHeight-8,e.clientY+14)}px`
      }
      return
    }
    const d=drag
    if(e.pointerId!==d.id)return
    const path=Navigation.motion(e,node.getBoundingClientRect(),d.mode)
    const at=path.at(-1)
    if(!d.moved){
      if(!path.some(([x,y])=>Math.hypot(x-d.start[0],y-d.start[1])>=4))return
      d.moved=true
      tip.hidden=true
      if(d.mode==='pointer')return
      if(d.plot&&player.playing)player.pause()
    }
    if(!d.plot||d.mode==='pointer')return
    if(d.mode==='axis'||d.mode==='pan'){
      node.classList.add('panning')
      refresh(Navigation.change(d.plot,d.start,at,d.mode,d.axis))
    }else preview(d,path)
  })
  node.addEventListener('pointerup',e=>{
    const d=drag
    if(!d||d.id!==e.pointerId)return
    if(d.shape)preview(d,[point(e)])
    finish()
    if(!d.moved){
      if(d.near)select([d.near.id],false,d.plot.detail?`pt-${d.near.id}`:undefined,e.shiftKey)
      else if(d.element.dataset.items)select(d.element.dataset.items.split(',').map(Number),false,d.element.dataset.pick,e.shiftKey)
      return
    }
    if(!d.shape)return
    if(d.mode==='zoom'){
      refresh(Navigation.change(d.plot,d.start,point(e),'zoom'))
    }else{
      const ids=Navigation.hit(d.plot.visible,d.path,d.mode==='lasso')
      select(ids,true,null,e.shiftKey)
    }
  })
  node.addEventListener('dblclick',e=>{
    if(current()&&!e.target.dataset.items)refresh(null)
  })
  node.addEventListener('pointercancel',finish)
  node.addEventListener('lostpointercapture',finish)
  node.addEventListener('pointerleave',()=>{tip.hidden=true})
}

function splitImage(ctx,width,top) {
  const split=Compare.splitSelection(ctx)
  if(!split)return {height:0,body:''}
  const {title,size,groups}=Summary.distribution(ctx,split)
  const cols=Math.min(groups.length,Math.floor(width/168))
  const height=47+Math.ceil(groups.length/cols)*21
  const body=[Charts.label(width/2+12,top+11,`${title} | ${size}`,13,Charts.token('ink'))]
  let x=12
  groups.forEach((g,i)=>{
    const length=width*g.width/100
    body.push(`<rect x="${x}" y="${top+21}" width="${length}" height="9" fill="${g.color}"/>`)
    x+=length
    const left=17+i%cols*(width/cols)
    const y=top+48+Math.floor(i/cols)*21
    body.push(`<circle cx="${left}" cy="${y-4}" r="4" fill="${g.color}"/>`,
      Charts.label(left+10,y,`${g.name} ${g.share} (${g.count})`,12,Charts.token('ink'),'text-anchor="start"'))
  })
  return {height,body:body.join('')}
}

function sampleCaption(ctx,result){
  if(!ctx.detailBase)return ''
  return result.reference?`Source (${result.reference.items.length}) | `:`Selected (${result.items.length}) | `
}

function layerImage(ctx,graphs) {
  const columns=LayerView.current()
  const width=Math.max(270,...graphs.map(g=>g.width.baseVal.value))
  const height=Math.max(...graphs.map(g=>g.height.baseVal.value))
  const total=width*columns.length+24
  const title=Demo.methods[ctx.runs[0]][0]+' | '+(ctx.view==='relationships'?Summary.relations[ctx.relation]:document.getElementById('title').textContent)
  const subtitle=`R${ctx.ep+1} | ${ctx.time.toFixed(1)} s | ${ctx.rows.length} windows`+
    (ctx.detailBase?' selected':ctx.selection?' | '+ctx.selection.size+' selected':'')+(ctx.view==='clusters'?' | State shares of '+(ctx.selection?'selection':'sample'):'')
  const legends=columns.map(c=>LayerMode.shares(c).filter(({code})=>
    c.view!=='details'||c.results[0].axisCodes.includes(code)))
  const rows=ctx.view==='relationships'?0:Math.ceil(Math.max(...legends.map(a=>a.length))/3)
  const body=columns.map((c,i)=>{
    const g=graphs[i],w=g.width.baseVal.value
    const focus=c.active.labels[0]
    const info=LayerView.title(c)+' | '+c.names[focus]
    const label=ctx.view==='details'?`${sampleCaption(c,c.results[0])}${c.query.chart} | ${c.query.low||'min'} to ${c.query.high||'max'}`:''
    const legend=!rows?'':legends[i].map(({code,percent},j)=>{
      const x=(j%3+.5)*width/3,y=height+22+Math.floor(j/3)*18
      const value=c.names[code]+(ctx.view==='clusters'?' '+Charts.percent(percent):'')
      return `<circle cx="${x-35}" cy="${y-4}" r="4" fill="${c.colors[code]}"/>`+Charts.label(x+5,y,value,11)
    }).join('')
    return `<g transform="translate(${12+i*width} 97)">${Charts.label(width/2,-27,info,13,Charts.token('ink'))}
      ${Charts.label(width/2,-9,label,11)}<g transform="translate(${(width-w)/2} 0)">${g.innerHTML.replace(/ (?:data-items|data-tip|data-pick|aria-label)="[^"]*"/g,'')}</g>${legend}</g>`
  }).join('')
  const h=height+rows*18+118
  return Charts.svg(total,h,`<rect width="100%" height="100%" fill="white"/>
    ${Charts.label(total/2,23,title,16,Charts.token('ink'))}${Charts.label(total/2,44,subtitle,12)}${body}`)
}

function chartImage(ctx) {
  const graphs = [...document.querySelectorAll('.comparison .chart:not([hidden]) > svg')]
  if(LayerView.active())return layerImage(ctx,graphs)
  const width = Math.max(...graphs.map(g => g.width.baseVal.value), 560 / graphs.length)
  const total = width * graphs.length
  const height = graphs[0].height.baseVal.value
  const headline = document.getElementById('title').textContent
  const subject = document.getElementById('subject').selectedOptions[0].text
  const title = `${headline} | ${subject} | ${Demo.title}`
  const methods = graphs.map((g,i) => `<g transform="translate(${12+i*width+(width-g.width.baseVal.value)/2} 68)">
    ${Charts.label(g.width.baseVal.value/2,-10,`${sampleCaption(ctx,ctx.results[i])}${graphs.length === 1 ? '' : i ? 'B | ' : 'A | '}${Demo.methods[ctx.runs[i]][0]}`,14)}
    ${g.innerHTML.replace(/ (?:data-items|data-tip|data-pick|aria-label)="[^"]*"/g,'')}</g>`).join('')
  const groups = Analysis.detailCodes(ctx).filter(i=>ctx.view==='clusters' ? !ctx.hidden.has(i) : ctx.query.codes.includes(i))
  const labels = groups.map(i=>ctx.names[i])
  const colors = groups.map(i=>ctx.colors[i])
  const q = ctx.query
  const info = {
    details:`${q.chart} | ${Summary.axes(ctx)[q.metric]} | ${q.low||'min'} to ${q.high||'max'}`,
    relationships:Summary.relations[ctx.relation]+(ctx.relation==='similarity'?` | ${ctx.gridSize} x ${ctx.gridSize} quantiles`:''),
    clusters:ctx.differences ? 'Different cluster IDs' : 'Behavioral states'
  }[ctx.view]
  const note = `${info} | ${ctx.rows.length} time windows`+(ctx.detailBase?' selected':'')
  const key = ctx.view === 'relationships' ? '' : labels.map((name,i) => {
    const x = 12 + total * (i+.5) / labels.length
    return `<circle cx="${x}" cy="${height+82}" r="5" fill="${colors[i]}"/>${Charts.label(x,height+102,name,12)}`
  }).join('')
  const split=ctx.view==='relationships'?RelationReport.exportDetails(ctx,total,height+144):splitImage(ctx,total,height+144)
  return Charts.svg(total+24,height+145+split.height,`<rect width="100%" height="100%" fill="white"/>
    ${Charts.label(total/2+12,25,title,15,Charts.token('ink'))}${methods}${key}${Charts.label(total/2+12,height+128,note,12)}${split.body}`)
}

async function saveCharts(ctx, format) {
  const image = chartImage(ctx)
  const doc=new DOMParser().parseFromString(image,'image/svg+xml')
  if(doc.querySelector('parsererror'))throw new Error('Invalid SVG. Check the chart labels.')
  const url = URL.createObjectURL(new Blob([image],{type:'image/svg+xml;charset=utf-8'}))
  function download(src, kind) {
    const a = document.createElement('a')
    a.download = `behaviall-${ctx.view}-${LayerView.active()?'layers':ctx.layer}.${kind}`
    a.href = src
    a.click()
  }
  try {
    let png
    if (format !== 'svg') {
      const img = new Image()
      img.src = url
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width*2
      canvas.height = img.height*2
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
      png=canvas.toDataURL('image/png')
      if(!png.startsWith('data:image/png'))throw new Error('Image too large. Try saving SVG.')
    }
    if(format!=='png')download(url,'svg')
    if(png)download(png,'png')
  } finally {
    setTimeout(() => URL.revokeObjectURL(url),1000)
  }
}

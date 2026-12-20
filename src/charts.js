const Charts = (() => {
  const style = getComputedStyle(document.documentElement)
  const token = name => style.getPropertyValue(`--${name}`).trim()
  const palette = name => {
    const shades=token(name).split(/\s+/)
    if(!name.endsWith('-recorded'))return shades
    const n=Demo.layers[name.split('-')[0]].names.length
    if(n>shades.length)return Array.from({length:n},(_,i)=>'hsl('+((i*137.508)%360)+' 49% 42%)')
    return Array.from({length:n},(_,i)=>shades[Math.round(i*(Math.max(n,Math.min(10,shades.length))-1)/Math.max(1,n-1))])
  }
  const ink = token('ink')
  const muted = token('muted')
  const sampleFill=token('sample-fill'),sampleEdge=token('sample-edge'),samplePoint=token('sample-point')
  const percent = n => n == null ? '-' : `${n.toFixed(1)}%`
  const text=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const label = (x, y, str, size, color = muted, extra = '') =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" ${extra}>${text(str)}</text>`
  const line = (x, y, u, v, color = token('grid'), extra = '') =>
    `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${color}" ${extra}/>`
  const link = (items, title, key) => {
    const ids = items.length ? `data-items="${items.map(row => row.id).join(',')}"` : ''
    return `${ids} data-tip="${title}"${key == null ? '' : ` data-pick="${key}"`}`
  }
  const svg = (w, h, body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" text-anchor="middle" font-family="Segoe UI, sans-serif">${body}</svg>`

  function axes(w, h, names, x, y, cats = null, uniform = false) {
    const small = w < 310
    const size = small ? 10 : 12
    const ticks = (domain, n) => Array.from({length: n + 1}, (_, i) => domain[0] + (domain[1] - domain[0]) * i / n)
    const fmt = (num,domain) => +num.toFixed(Math.max(2,Math.min(6,2-Math.floor(Math.log10(domain[1]-domain[0])))))
    const yt = y[0]===0 && y[1]===2.5 ? 5 : (names[1].includes('BL/s') && y[0]<0 || names[1].includes('deg')) ? 6 : 4
    const labelWidth=Math.max(...ticks(y,yt).map(v=>String(fmt(v,y)).length))*size*.56
    const gutter=Math.max(small?38:55,Math.ceil(labelWidth)+size*2+6)
    const usableWidth=w-gutter-(small?11:22),usableHeight=h-(small?59:65)
    let width=usableWidth,height=usableHeight
    if(uniform&&width>0&&height>0){
      const pixels=Math.min(width/(x[1]-x[0]),height/(y[1]-y[0]))
      width=pixels*(x[1]-x[0])
      height=pixels*(y[1]-y[0])
    }
    const padX=(usableWidth-width)/2,padY=(usableHeight-height)/2
    const left=gutter+padX,top=15+padY,right=left+width,bottom=top+height
    const X = value => left + width * (value - x[0]) / (x[1] - x[0])
    const Y = value => bottom - height * (value - y[0]) / (y[1] - y[0])
    const frame = []
    const xt = small||uniform&&width<280 ? 2 : [2.5,5,100].includes(x[1]) ? 5 : 6
    if (cats) {
      const stagger=width/cats.length<size*2
      cats.forEach((name,i)=>{
        const offset=stagger?12+(i%2)*(size+1):17
        frame.push(label(X(i+.5),bottom+offset,small?String(name).slice(0,3):name,size))
      })
    } else {
      for (const v of ticks(x, xt)) {
        frame.push(line(X(v), top, X(v), bottom), label(X(v), bottom + 17, fmt(v,x), size))
      }
    }
    for (const v of ticks(y, yt)) {
      frame.push(line(left, Y(v), right, Y(v), Math.abs(v) < .00001 ? token('axis') : token('grid')),
                 label(left - 7, Y(v) + 4, fmt(v,y), size, muted, 'text-anchor="end"'))
    }
    frame.push(label(left + width / 2, h - padY - 7, names[0], size, ink),
               label(0, 0, names[1], size, ink, `transform="translate(${padX+(small?10:14)} ${top + height / 2}) rotate(-90)"`))
    return {left, top, right, bottom, width, height, X, Y, grid: frame.join('')}
  }

  function axisHandles(plot) {
    const {left,top,width,height,domains}=plot
    return (domains.x?`<rect x="${left}" y="${top+height}" width="${width}" height="35" fill="transparent" data-axis="x" cursor="ew-resize"/>`:'')+
      `<rect x="${Math.max(0,left-80)}" y="${top}" width="${Math.min(left,80)}" height="${height}" fill="transparent" data-axis="y" cursor="ns-resize"/>`
  }
  let clipNumber=0
  function scaled(ctx,w,h,labels,base,key,cats,points=false) {
    const view=Navigation.viewport(ctx,base,key,points)
    const uniform=key==='tsne'
    const space=axes(w,h,labels,cats?[0,cats.length]:view.domains.x,view.domains.y,cats,uniform)
    const {left,top,width,height}=space
    const plot={...view,left,top,width,height,visible:[]}
    const id='plot-clip-'+(++clipNumber)
    const result=(content,overlay='')=>({
      body:space.grid+`<defs><clipPath id="${id}"><rect x="${left}" y="${top}" width="${width}" height="${height}"/></clipPath></defs>`+
        `<g clip-path="url(#${id})">${content}</g>`+axisHandles(plot)+overlay,plot
    })
    return {...space,plot,result}
  }

  function densityLayer(w,h) {
    const canvas=document.createElement('canvas')
    canvas.width=w*1.5
    canvas.height=h*1.5
    const pen=canvas.getContext('2d')
    pen.scale(1.5,1.5)
    return {
      dot(x,y,color,alpha) {
        pen.globalAlpha=alpha
        pen.fillStyle=color
        pen.fillRect(x-1.4,y-1.4,2.8,2.8)
      },
      svg:()=>`<image width="${w}" height="${h}" href="${canvas.toDataURL()}" pointer-events="none"/>`
    }
  }

  function scatter(w, h, ctx, side) {
    const {rows, layer, colors, names, hidden, differences, active, selection} = ctx
    const {key,axes,base,point}=ClusterProjection.chart(ctx)
    const {left,top,right,bottom,X,Y,plot,result}=scaled(ctx,w,h,axes,base,key,null,true)
    const content = []
    const visible = plot.visible
    const dense=rows.length>1500?densityLayer(w,h):null
    const filterSide=Compare.legendSide(ctx)
    const radius=key==='tsne'?Math.max(2,Math.min(3.6,Math.min(plot.width,plot.height)/105)):w<310?3.35:4.5
    for (const r of rows) {
      const row = ObservationWindows.side(r,side)
      const state = row.labels[side]
      const [px,py]=point(row)
      if(!Number.isFinite(px)||!Number.isFinite(py))continue
      const x = X(px), y = Y(py)
      if (hidden.has(row.labels[filterSide]) || differences && !row.differs || x < left || x > right || y < top || y > bottom) continue
      const opacity = selection && !selection.has(row.id) ? .14 : .84
      if (dense) {
        dense.dot(x,y,colors[state],selection?.has(row.id)?1:selection ? .06:.52)
        visible.push({id:row.id,x,y,row,state})
        continue
      }
      const assignment = row.labels.length === 1 ? names[state] : `A  ${names[row.labels[0]]}   |   B  ${names[row.labels[1]]}`
      const tip = `Recording ${row.ep + 1} | ${row.a??row.i * Demo.step}-${row.b??(row.i+1) * Demo.step} s&#10;${assignment}&#10;${axes.map((name, i) => `${name}  ${[px,py][i].toFixed(2)}`).join('&#10;')}`
      content.push(`<circle cx="${x}" cy="${y}" r="${radius}" fill="${colors[state]}" fill-opacity="${opacity}" stroke="white" stroke-width=".7" ${link([row], tip)}/>`)
      visible.push({id:row.id,x,y,row})
    }
    if(dense) {
      if(selection)for(const p of visible)if(selection.has(p.id))dense.dot(p.x,p.y,colors[p.state],1)
      content.push(dense.svg())
    }
    const current = visible.find(p => p.id === active.id)
    let cursor=''
    if (current) {
      const {x, y} = current
      cursor=`<g pointer-events="none">
        ${line(left,y,x,y,ink,'stroke-dasharray="3 4" stroke-opacity=".5"')}
        ${line(x,y,x,bottom,ink,'stroke-dasharray="3 4" stroke-opacity=".5"')}
        <circle cx="${x}" cy="${y}" r="${radius+4}" fill="white" stroke="${ink}" stroke-width="2"/>
        <circle cx="${x}" cy="${y}" r="${radius+1}" fill="${colors[active.labels[side]]}"/></g>`
    }
    if (!visible.length) content.push(label(left + plot.width / 2, top + plot.height / 2, 'No visible windows', 12))
    if(dense||key==='tsne')plot.describe=p=>{
      const r=p.row
      return `${Demo.recordings[r.ep].name} | ${r.a??r.i} s | ${r.labels.map(i=>names[i]).join(' / ')}\n${axes.map((name,i)=>name+' '+Summary.fmt(point(r)[i])).join(' | ')}`
    }
    return result(content.join(''),cursor)
  }

  const highlight = (ctx,items) => !ctx.selection || items.some(r=>ctx.selection.has(r.id)) ? 1 : .23
  const countSelected = (ctx,items) => ctx.selection ? `&#10;${Analysis.times(items).filter(id=>ctx.selection.has(id)).length} selected windows` : ''

  function detailRange(ctx) {
    const {metric}=ctx.query
    const range=Demo.layers[ctx.layer].bounds?.[metric]||Demo.layers[ctx.layer][metric]
    if(Array.isArray(range))return range
    let lo=0,hi=0
    for(const row of ctx.all){
      const v=row[metric]
      if(!Number.isFinite(v))continue
      lo=Math.min(lo,v)
      hi=Math.max(hi,v)
    }
    if(hi===lo)return [0,1]
    const unit=10**Math.floor(Math.log10((hi-lo)/4))
    return [Math.floor(lo/unit)*unit,Math.ceil(hi/unit)*unit]
  }

  function sampleBar(x,y,w,zero,minHeight=1){
    const bar=`<rect x="${x}" y="${Math.min(zero,y)}" width="${w}" height="${Math.max(minHeight,Math.abs(zero-y))}" fill="${sampleFill}"/>`
    return bar+(w<5||Math.abs(zero-y)<1?'':line(x,y,x+w,y,sampleEdge,'stroke-width="1.2"'))
  }

  function detailFrame(space,data,back,marks){
    const {result,right,left,top,width,height}=space
    const full=data.background?.items.length
    const empty=!(data.reference||data).items.length
    const background=full?`<g data-background="full" pointer-events="none" aria-hidden="true">${back.join('')}</g>`:''
    let note=''
    if(full){
      const text=`Full sample (${full.toLocaleString('en-US')})`
      note=`<g pointer-events="none"><rect x="${right-111}" y="2" width="10" height="9" fill="${sampleFill}" stroke="${sampleEdge}"/>`+
        label(right-96,10,text,10,muted,'text-anchor="start"')+'</g>'
    }
    if(empty){
      const text=!data.valid?'Check minimum and maximum':full?'No selected windows':'No matching windows'
      const x=left+width/2,y=top+height/2
      note+=`<g pointer-events="none"><rect x="${left}" y="${y-13}" width="${width}" height="25" fill="white" opacity=".9"/>`+label(x,y+4,text,11,ink)+'</g>'
    }
    return result(background+marks.join(''),note)
  }

  function detailHistogram(w,h,ctx,data,groups,original,domain,metric){
    const space=scaled(ctx,w,h,[metric,'Within state (%)'],{x:domain,y:[0,100]},'hist-'+ctx.query.metric)
    const {X,Y}=space
    const bars=[],back=[]
    const step=(domain[1]-domain[0])/10
    const bw=(X(domain[1])-X(domain[0]))/10/groups.length
    const slot=Math.max(.75,bw-.4)
    for(const [k,g] of groups.entries()){
      const full=original.get(g.code)
      const all=full?.n?Analysis.histogram(full.items,ctx.query.metric,domain):null
      const bins=Analysis.histogram(g.items,ctx.query.metric,domain)
      for(const [j,bin] of bins.entries()){
        const start=domain[0]+step*j,x=X(start)+k*bw
        const base=all?100*all[j].length/full.n:0
        if(base)back.push(sampleBar(x,Y(base),slot,Y(0),0))
        if(!bin.length)continue
        const share=100*bin.length/g.n
        const inset=all?slot*.18:0
        const tip=`${g.name} | ${start.toFixed(2)} to ${(start+step).toFixed(2)}&#10;`+
          (all?`Selected: ${bin.length} / ${g.n} | ${percent(share)}&#10;Full sample: ${all[j].length} / ${full.n} | ${percent(base)}&#10;Change: ${Summary.signed(share-base,1)} pp`:
          `${bin.length} / ${g.n} | ${percent(share)}${countSelected(ctx,bin)}`)
        bars.push(`<rect x="${x+inset}" y="${Y(share)}" width="${slot-2*inset}" height="${Y(0)-Y(share)}" fill="${ctx.colors[g.code]}" opacity="${highlight(ctx,bin)}" ${link(bin,tip,`bin-${g.code}-${j}`)}/>`)
      }
    }
    return detailFrame(space,data,back,bars)
  }

  const pointX=(x,dx,id)=>x+dx*Math.sin(id*128.3)*.87

  function details(w,h,ctx,side) {
    const q=ctx.query
    const data=ctx.results[side]
    const shown=data.reference||data
    const items=shown.items
    const byCode=new Map(shown.groups.map(g=>[g.code,g]))
    const groups=data.axisCodes.map(code=>byCode.get(code)??{code,name:ctx.names[code],n:0,items:[]})
    const original=new Map(data.background?.groups.map(g=>[g.code,g]))
    if(data.reference&&!ctx.selection)ctx={...ctx,selection:ctx.scope}
    const metric=Summary.axes(ctx)[q.metric]
    const domain=detailRange(ctx)
    const n=groups.length
    if(q.chart==='hist')return detailHistogram(w,h,ctx,data,groups,original,domain,metric)
    const space=scaled(ctx,w,h,['State',metric],{y:domain},'details-'+q.metric+'-'+q.chart,groups.map(g=>g.name),q.chart==='points')
    const {X,Y,width,plot,top,bottom}=space
    const back=[]
    const parts=[]
    const visible=plot.visible,foreground=[]
    const dense=items.length>1500 && q.chart==='points'?densityLayer(w,h):null
    const dx=Math.min(34,width/n*.31)
    const cloud=data.background?.items.length>1500&&q.chart==='points'?densityLayer(w,h):null
    groups.forEach((g,i)=>{
      const x=X(i+.5),color=ctx.colors[g.code],full=original.get(g.code)
      if(full?.n){
        if(q.chart==='points'){
          for(const row of full.items){
            const a=pointX(x,dx,row.id),b=Y(row[q.metric])
            if(b<top||b>bottom)continue
            if(cloud)cloud.dot(a,b,samplePoint,.55)
            else back.push(`<circle cx="${a}" cy="${b}" r="3" fill="${samplePoint}" opacity=".5"/>`)
          }
          back.push(line(x-dx,Y(full.mean),x+dx,Y(full.mean),sampleEdge,'stroke-width="2"'))
        }else back.push(sampleBar(x-dx,Y(full[q.chart]),dx*2,Y(0)))
      }
      if (!g.n) return
      if (q.chart==='points') {
        for (const row of g.items) {
          const muted=ctx.selection&&!ctx.selection.has(row.id)
          const a=pointX(x,dx,row.id), b=Y(row[q.metric])
          if(b<top||b>bottom)continue
          if(dense) {
            dense.dot(a,b,color,muted?.05:.7)
            visible.push({id:row.id,x:a,y:b,row,name:g.name})
            if(ctx.points.includes(row.id)||row.id===ctx.active.id)parts.push(`<circle cx="${a}" cy="${b}" r="5" stroke="${ink}" stroke-width="2" fill="${color}"/>`)
            continue
          }
          const tip=`${g.name} | Recording ${row.ep+1} | ${row.a??row.i*Demo.step}-${row.b??(row.i+1)*Demo.step} s&#10;${metric} ${row[q.metric].toFixed(3)}`
          const chosen=ctx.points.includes(row.id)||row.id===ctx.active.id
          const layer=chosen||data.reference&&!muted?foreground:parts
          layer.push(`<circle cx="${a}" cy="${b}" r="${chosen?5:3.6}" stroke="${chosen?ink:'white'}" stroke-width="${chosen?2:.6}" fill="${color}" opacity="${muted?.085:.85}" ${link([row],tip,`pt-${row.id}`)}/>`)
          visible.push({id:row.id,x:a,y:b})
        }
        parts.push(line(x-dx,Y(g.mean),x+dx,Y(g.mean),ink,`stroke-width="2" opacity="${highlight(ctx,g.items)}" pointer-events="none"`))
      } else {
        const y=Y(g[q.chart])
        const half=full?.n?dx*.62:dx
        if(g.n<=5&&width/n>=27&&(!data.reference||highlight(ctx,g.items)===1)){
          const above=y-top>=24
          const pos=above?y-20:Math.min(bottom-3,y+22)
          parts.push(label(x,pos,'n='+g.n,10,ink,'paint-order="stroke" stroke="white" stroke-width="3" pointer-events="none"'))
        }
        const origin=data.reference?'Original sample | ':''
        const tip=full?.n?
          `${g.name} | ${q.chart}&#10;Selected: ${g[q.chart].toFixed(3)} (n = ${g.n})&#10;Full sample: ${full[q.chart].toFixed(3)} (n = ${full.n})&#10;Change: ${Summary.signed(g[q.chart]-full[q.chart],3)}`:
          `${origin}${g.name} | ${g.n} windows&#10;${q.chart} ${g[q.chart].toFixed(3)}${countSelected(ctx,g.items)}`
        parts.push(`<rect x="${x-half}" y="${Math.min(y,Y(0))}" width="${half*2}" height="${Math.max(1,Math.abs(y-Y(0)))}" rx="3" fill="${color}" opacity="${highlight(ctx,g.items)}" ${link(g.items,tip,`group-${g.code}`)}/>`,
          data.reference&&highlight(ctx,g.items)<1?'':label(x,y+(g[q.chart]<0?13:-6),g[q.chart].toFixed(2),w<300?9:11,ink,
            full?.n?'paint-order="stroke" stroke="white" stroke-width="2" pointer-events="none"':''))
      }
    })
    if(cloud)back.unshift(cloud.svg())
    if(dense)parts.unshift(dense.svg())
    parts.push(...foreground)
    plot.detail=true
    if(dense)plot.describe=p=>`${p.name} | ${Demo.recordings[p.row.ep].name} | ${p.row.a??p.row.i} s\n${metric} ${p.row[q.metric].toFixed(3)}`
    return detailFrame(space,data,back,parts)
  }

  function render(node, ctx, side) {
    const w = Math.max(150, node.clientWidth), h = Math.max(150, node.clientHeight)
    const make = {scatter,details,matrix:RelationView.matrix}[SocoViews.get(ctx.view).chart]
    const result = make(w,h,ctx,side)
    node.innerHTML = svg(w,h,result.body)
    if (ctx.pick != null && (!ctx.detailBase||ctx.results[side].reference)) {
      const mark = node.querySelector(`[data-pick="${ctx.pick}"]`)
      mark?.setAttribute('stroke',ink)
      mark?.setAttribute('stroke-width',2)
    }
    return result.plot
  }

  return {render, token, palette, percent, svg, label}
})()

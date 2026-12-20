const PredictionCharts=(()=>{
  const {h,fmt}=StudyUI
  function matrix(r,rows,selected){
    const names=r.task.classes
    const counts=names.map(()=>names.map(()=>0))
    const index=new Map(names.map((c,i)=>[c.id,i]))
    for(const c of rows)if(c.observed!=null)counts[index.get(c.observed)][index.get(c.predicted)]++
    const max=Math.max(1,...counts.map(row=>Math.max(...row)))
    return `<div class="study-scroll"><table class="pr-matrix"><caption>Observed rows / predicted columns</caption>
      <thead><tr><th scope="col">Observed</th>${names.map(c=>'<th scope="col">'+h(c.name)+'</th>').join('')}</tr></thead>
      <tbody>${counts.map((row,i)=>'<tr><th scope="row">'+h(names[i].name)+'</th>'+row.map((n,j)=>
        `<td><button aria-label="Observed ${h(names[i].name)}, predicted ${h(names[j].name)}, ${n} cases" data-cell="${i},${j}" aria-pressed="${selected===i+','+j}" ${n?'':'disabled'} style="--level:${Math.round(n*65/max)+10}%" class="${i===j?'correct':'error'}">${n}</button></td>`).join('')+'</tr>').join('')}</tbody></table></div>`
  }
  function plot(points,xTitle,yTitle,mode){
    if(!points.length)return ''
    let x=points.map(p=>p.x),y=points.map(p=>p.y)
    if(mode==='observed')x=y=x.concat(y)
    if(mode==='residual')y.push(0)
    function axis(values,start,end){
      const lo=values.reduce((a,b)=>Math.min(a,b)),hi=values.reduce((a,b)=>Math.max(a,b))
      const pad=(hi-lo||Math.abs(hi)||1)*.08
      const scale=v=>start+(v-lo+pad)/(hi-lo+2*pad)*(end-start)
      const ticks=lo===hi?[lo]:Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4)
      return {scale,ticks}
    }
    const X=axis(x,80,539),Y=axis(y,192,16)
    const px=p=>X.scale(p.x),py=p=>Y.scale(p.y)
    if(mode==='series'&&new Set(x).size<=8)X.ticks=[...new Set(x)]
    const grid=Y.ticks.map(v=>`<path d="M80 ${Y.scale(v)} H539"/><text x="74" y="${Y.scale(v)+4}" text-anchor="end">${+v.toPrecision(4)}</text>`).join('')+
      X.ticks.map(v=>`<text x="${X.scale(v)}" y="210">${+v.toPrecision(4)}</text>`).join('')
    const line=mode==='series'?`<polyline points="${points.map(p=>px(p)+','+py(p)).join(' ')}"/>`:
      mode==='residual'?`<path d="M80 ${Y.scale(0)} H539"/>`:'<path d="M80 192 L539 16"/>'
    return `<svg class="pr-plot" viewBox="0 0 560 242" aria-label="${h(yTitle)} by ${h(xTitle)}" text-anchor="middle">
      <g class="pr-grid">${grid}</g><g class="pr-line">${line}</g>
      <text x="308" y="235">${h(xTitle)}</text><text transform="translate(14 105) rotate(-90)">${h(yTitle)}</text>
      ${points.map(p=>`<circle tabindex="0" role="button" aria-label="${h(p.label)}" data-${mode==='series'?'point':'case'}="${p.i}" cx="${px(p)}" cy="${py(p)}" r="${p.active?6:4}" class="${p.active?'active':''}"><title>${h(p.label)} / ${p.x}, ${p.y}</title></circle>`).join('')}</svg>`
  }
  function regression(r,rows,residual,selected,indices){
    const points=rows.filter(c=>c.observed!=null).map(c=>({i:indices.get(c),x:c.observed,y:residual?c.predicted-c.observed:c.predicted,label:c.case_id,active:c===selected}))
    const unit=' ('+r.task.unit+')'
    return plot(points,'Observed'+unit,(residual?'Predicted - observed':'Predicted')+unit,residual?'residual':'observed')
  }
  function series(rows,field,metric){
    return plot(rows.map(({r,x,y},i)=>({i,x,y,label:r.title,active:i===0})).sort((a,b)=>a.x-b.x),
      field.name+(field.unit?' ('+field.unit+')':''),metric.name+' ('+metric.unit+')','series')
  }
  function ranges(c){
    const a=c.input_range_s,b=c.target_range_s
    if(!a&&!b)return ''
    if(a&&b&&a[0]===b[0]&&a[1]===b[1])return '<span>Input and target / '+a[0]+' - '+a[1]+' s</span>'
    const start=Math.min(a?.[0]??Infinity,b?.[0]??Infinity),end=Math.max(a?.[1]??0,b?.[1]??0)
    const bar=(range,label)=>range?`<span class="pr-${label}" style="left:${100*(range[0]-start)/(end-start)}%;width:${100*(range[1]-range[0])/(end-start)}%"></span>`:''
    const gap=a&&b?b[0]-a[1]:null
    const label=(range,name)=>range?name+' '+range[0]+' - '+range[1]+' s':''
    return `<div class="pr-time">${bar(a,'input')}${bar(b,'target')}</div><div class="study-flow">
      ${a?'<strong>'+label(a,'Input')+'</strong>':''}
      ${gap!=null?'<span>'+(gap<0?'Overlap ':'Gap ')+fmt(Math.abs(gap))+' s</span>':''}
      ${b?'<strong class="pr-target-label">'+label(b,'Target')+'</strong>':''}</div>`
  }
  return {matrix,regression,series,ranges}
})()

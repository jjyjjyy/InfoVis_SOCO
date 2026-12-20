const RelationReport=(()=>{
  const {phrase,pct,count,cols,lane}=RelationView
  const pairs=(ctx,result,side)=>Links.entries(result).filter(x=>x.cell.items.length)
    .sort((a,b)=>b.cell.items.length-a.cell.items.length).map(x=>({
      name:phrase(ctx,x.key),n:x.cell.items.length,value:x.cell.value,color:cols(result.target)[x.j],
      selected:ctx.linked?.from===side&&ctx.link.codes.includes(x.key),action:`data-link="${x.key}" data-side="${side}"`
    }))
  function bars(rows) {
    return `<div class="relation-bars">${rows.map(r=>`<button ${r.action} aria-pressed="${!!r.selected}">
      <span>${r.name}</span><i><i style="width:${r.value}%;background:${r.color}"></i></i>
      <b>${pct(r.value)}</b><span>${count(r.n)}</span></button>`).join('')}</div>`
  }
  function flow(ctx,side) {
    const result=ctx.results[side]
    const edges=Links.entries(result).filter(x=>x.cell.items.length)
    const total=edges.reduce((sum,e)=>sum+e.cell.items.length,0)
    if(!total)return '<p>No cases in this sample.</p>'
    const w=410,h=Math.max(106,Math.max(ctx.names.length,Demo.layers[result.target].names.length)*14)
    const data=[],colors=cols(result.target)
    const a=ctx.names,b=Demo.layers[result.target].names
    const track=(h-4*Math.max(a.length,b.length))/total
    function column(names,right) {
      let y=2
      return names.map((name,i)=>{
        const n=edges.filter(e=>(right?e.j:e.i)===i).reduce((s,e)=>s+e.cell.items.length,0)
        const height=track*n,pos=y
        y+=height+4
        if(n)data.push(`<rect x="${right?334:68}" y="${pos}" width="8" height="${height}" fill="${right?colors[i]:ctx.colors[i]}"/>`,
          Charts.label(right?346:64,Math.min(h-1,Math.max(10,pos+height/2+3)),name,10,Charts.token('ink'),`text-anchor="${right?'start':'end'}"`))
        return pos
      })
    }
    const left=column(a,false),right=column(b,true)
    const paths=edges.sort((a,b)=>a.i-b.i||a.j-b.j).map(({cell,i,j,key})=>{
      const n=cell.items.length,thick=n*track,y=left[i]+thick/2,z=right[j]+thick/2
      left[i]+=thick
      right[j]+=thick
      const desc=`${phrase(ctx,key)} | ${count(n)} | ${pct(cell.value)} of row`
      return `<path d="M76,${y} C202,${y} 208,${z} 334,${z}" stroke="${ctx.colors[i]}" stroke-width="${thick}" fill="none" data-link="${key}" data-side="${side}" role="button" tabindex="0" aria-label="${desc}"><title>${desc}</title></path>`
    })
    const head=ctx.relation==='method'?`${lane(ctx,side)} -> ${lane(ctx,1-side)}`:ctx.relation==='next'?'Now -> Next':`${Demo.layers[ctx.layer].title} -> ${Demo.layers[result.target].title}`
    return `<div class="rel-flow"><b>${head}</b><svg viewBox="0 0 ${w} ${h}" aria-label="Flows proportional to case counts">${paths.join('')}${data.join('')}</svg></div>`
  }

  function comparison(ctx) {
    const {from,to,ids,group,distribution}=ctx.linked
    const title=ctx.relation==='next'?'transitions':'co-occurrences'
    const rows=distribution.map(g=>({name:phrase(ctx,g.key),n:g.n,value:g.value,
      selected:group?.key===g.key,action:`data-outcome="${g.key}"`,color:cols(ctx.results[to].target)[Links.pair(g.key)[1]]}))
    const head=`${lane(ctx,from)} -> ${lane(ctx,to)} | ${count(ids.length)} ${title}`
    const reset=`<button class="light" data-outcome="" ${group?'':'hidden'}>All ${count(ids.length)}</button>`
    const diff=ctx.linked.different
    const different=diff?`<button class="light" aria-pressed="${group?.key==='different'}" data-outcome="different" title="At least one ID changed across models. IDs alone do not establish a behavior change.">Different IDs | ${count(diff)} (${pct(diff*100/ids.length)})</button>`:''
    return `<div class="rel-header"><b>${head}</b>${group?`<span>${count(group.n)} cases</span>`:''}${different}${reset}</div>${bars(rows)}`
  }

  function spatial(ctx) {
    const side=ctx.linked?.from??0,r=ctx.results[side]
    if(!ctx.linked){
      const closest=Links.entries(r).filter(e=>e.i<e.j&&e.cell.value!=null)
      const distance=ctx.relation==='distance'
      closest.sort((a,b)=>(distance?1:-1)*(a.cell.value-b.cell.value))
      return `<div class="rel-header"><b>${lane(ctx,side)} | Closest pairs</b><span>${distance?'Distance in standard deviations':'Overlap in a shared quantile grid'}</span></div>
        <div class="rel-chips">${closest.slice(0,8).map(e=>`<button class="light" data-link="${e.key}" data-side="${side}">${phrase(ctx,e.key)} <b>${distance?e.cell.value.toFixed(2):pct(e.cell.value)}</b></button>`).join('')}</div>`
    }
    const code=ctx.link.codes.at(-1),[a,b]=Links.pair(code)
    const size=r.grid.size
    const maxima=Math.max(...r.profiles[a],...r.profiles[b])
    const maps=[r.profiles[a],r.profiles[b],r.profiles[a].map((v,i)=>Math.min(v,r.profiles[b][i]))]
    const panels=maps.map((d,j)=>{
      const fill=j===2?Charts.token('accent'):ctx.colors[j?b:a]
      const pixels=d.map((v,i)=>`<rect x="${i%size}" y="${size-1-Math.floor(i/size)}" width="1" height="1" fill="${fill}" opacity="${Math.sqrt(v/maxima)}"/>`)
      return `<div><svg viewBox="0 0 ${size} ${size}">${pixels.join('')}</svg>${j===2?'Overlap':ctx.names[j?b:a]}</div>`
    }).join('')
    const reps=[...new Set([a,b])].map(i=>{
      const rows=r.cells[i][i].items
      const first=Compare.representative(rows,ctx.scales)
      return `<button class="light" data-time="${first.id}">${Summary.dot(ctx.colors[i])} ${ctx.names[i]} | ${count(rows.length)} windows</button>`
    }).join('')
    const [x,y]=Demo.layers[ctx.layer].axes
    const numbers=ctx.relation==='distance'?`Distance ${r.cells[a][b].value.toFixed(2)} | |Changex| ${(Math.abs(r.centers[a].x-r.centers[b].x)/ctx.scales.x).toFixed(2)} SD | |Changey| ${(Math.abs(r.centers[a].y-r.centers[b].y)/ctx.scales.y).toFixed(2)} SD`:
      `Overlap ${pct(r.cells[a][b].value)} | ${size} x ${size} quantiles`
    return `<div class="rel-spatial"><div class="rel-distributions">${panels}</div><div><b>${lane(ctx,side)} | ${phrase(ctx,code)} | ${numbers}</b><p>X -> ${x} | Y (up) ${y}</p><div class="rel-chips">${reps}</div></div></div>`
  }

  function render(ctx) {
    if(ctx.results[0].spatial)return spatial(ctx)
    if(ctx.linked?.distribution.length)return comparison(ctx)
    const side=ctx.linked?.from??0,r=ctx.results[side]
    const rows=pairs(ctx,r,side)
    const title=ctx.relation==='method'?'State correspondence':ctx.relation==='next'?'Transitions by count':'Same-time co-occurrence'
    return `<div class="rel-overview">${flow(ctx,side)}<div><div class="rel-header"><b>${title}</b><span>Width = count | % of row</span></div>${bars(rows)}</div></div>`
  }
  function exportDetails(ctx,width,top) {
    const ref=ctx.linked
    if(!ref)return {height:0,body:''}
    const {from,to,ids,distribution,group}=ref
    const code=ctx.link.codes.length===1?phrase(ctx,ctx.link.codes[0]):`${ctx.link.codes.length} selected cells`
    const title=`${lane(ctx,from)} | ${code} | ${count(ids.length)} ${ctx.relation==='next'?'transitions':'windows'}`
    const note=distribution.length?` | Reclassified by ${lane(ctx,to)}`:''
    const list=[Charts.label(12+width/2,top+12,title+note,13,Charts.token('ink'))]
    const columns=Math.max(1,Math.floor(width/230))
    const lines=Math.ceil(distribution.length/columns)
    distribution.forEach((e,i)=>{
      const left=12+(i%columns)*width/columns
      const y=top+36+Math.floor(i/columns)*20
      const text=`${phrase(ctx,e.key)} | ${pct(e.value)} (${count(e.n)})`
      list.push(Charts.label(left+7,y,text,11,Charts.token('ink'),`text-anchor="start" font-weight="${e===group?700:400}"`),
        `<rect x="${left+160}" y="${y-7}" width="${(width/columns-170)*e.value/100}" height="7" fill="${Charts.token('violet')}"/>`)
    })
    return {height:30+lines*20,body:list.join('')}
  }
  return {render,exportDetails}
})()

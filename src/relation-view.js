const RelationView=(()=>{
  const {label,token}=Charts
  const titles={next:'State transitions',similarity:'Cluster similarity',cross:'Cross-layer',method:'Method match'}
  const pct=n=>n==null?'-':n>0&&n<.1?'<0.1%':n<100&&n>99.9?'>99.9%':`${+n.toFixed(1)}%`
  const count=n=>n.toLocaleString('en-US')
  const lane=(ctx,i)=>ctx.runs.length===1?Demo.methods[ctx.runs[i]][0]:i?'B':'A'
  const cols=layer=>Charts.palette(layer+(Demo.real?'-recorded':''))
  const subjects=key=>Demo.common?Demo.entityNames(key):key==='individual'?Demo.mice.map(subjectName):key==='pair'?
    Demo.pairs.map(p=>p.map(subjectName).join(' + ')):['All four']
  function phrase(ctx,code) {
    const [i,j]=Links.pair(code)
    const {spatial,target}=ctx.results[0]
    return `${ctx.names[i]} ${spatial?'vs':ctx.relation==='cross'?'x':'->'} ${Demo.layers[target].names[j]}`
  }
  function controls(ctx) {
    const {relation:r}=ctx
    const type=r==='distance'?'similarity':r
    const options={...titles,method:ctx.runs.length===1?'Compare methods':'Method match'}
    const crossDisabled=Compare.canCross?'':' disabled title="Cross-layer requires two observation layers"'
    const tabs=Object.entries(options).map(([id,name])=>`<button data-relation="${id}"${id==='cross'?crossDisabled:''} aria-pressed="${id===type}">${name}</button>`).join('')
    let settings=''
    if(r==='cross'){
      const {target,index}=Compare.targetOf(ctx)
      const choices=Object.fromEntries(Object.entries(Demo.layers).filter(([k])=>k!==ctx.layer&&(!Demo.common||ctx.crossKeys?.includes(k))&&(!ctx.layerMode||ctx.layerMode.keys.includes(k))).map(([k,v])=>[k,v.title]))
      settings=Summary.menu('cross-layer','Column layer',choices,target)
      if(target!=='group'&&!ctx.layerMode)settings+=Summary.menu('cross-subject','Column subject',subjects(target),index)
    }else if(type==='similarity'){
      settings=Summary.menu('similarity-metric','Measure',{similarity:'Distribution overlap',distance:'Centroid distance'},r)
      if(r==='similarity')settings+=Summary.menu('grid-size','Quantile grid',{6:'6 x 6',12:'12 x 12',24:'24 x 24'},ctx.gridSize)
    }else if(r==='next'){
      settings=Summary.menu('clip-radius','Before & after',Object.fromEntries([1,3,5,10].filter(n=>n>=Demo.step).map(n=>[n,`+/-${n} s`])),ctx.radius)
    }
    return `<div class="relation-tabs" role="group" aria-label="Relationship view">${tabs}</div>${settings}`
  }
  function caption(ctx,side) {
    const {target,index,spatial}=ctx.results[side]
    if(spatial)return `State | ${ctx.relation==='distance'?'standardized distance':'distribution overlap'}`
    if(ctx.relation==='cross')return `${Demo.layers[target].title} | ${subjects(target)[index]} | same time`
    if(ctx.relation==='method')return `Method ${lane(ctx,1-side)} | same time`
    if(Demo.common&&!Demo.regular)return 'Next state | contiguous windows'
    return `Next state | +${Demo.step} s`
  }
  function conditional(ctx,side){
    return ctx.linked?.to===side&&ctx.linked.lookup.size>0
  }
  function matrix(w,h,ctx,side) {
    const {cells,target,spatial}=ctx.results[side]
    const distance=ctx.relation==='distance'
    const part=!!ctx.layerLink||conditional(ctx,side)
    const link=ctx.layerLink||ctx.linked
    const shown=part&&link.group?new Set(link.cases):null
    const max=distance?Math.max(1,...ctx.results.flatMap(r=>r.cells.flat().map(c=>c.value||0))):100
    const names=Demo.layers[target].names
    const columnRun=ctx.runs[ctx.relation==='method'?1-side:side]
    const columns=Demo.common?StudySource.codes(target,columnRun):names.map((_,i)=>i)
    const rows=Demo.common?StudySource.codes(ctx.layer,ctx.runs[side]):cells.map((_,i)=>i)
    const left=Demo.real?48:w<350?48:78,top=23
    const width=(w-left-10)/columns.length,height=(h-top-43)/rows.length
    const size=Math.max(8,Math.min(12,height*.64,width/3.35))
    const center=left+width*columns.length/2
    const identity=ctx.relation==='next'?'Now':ctx.relation==='method'?`Method ${lane(ctx,side)}`:Demo.layers[ctx.layer].title
    const total=ctx.relation==='next'?cells.reduce((n,row)=>n+(row[0]?.total||0),0):0
    const rowLabel=ctx.relation==='next'?`${count(total)} transitions | Row = 100%`:'Each populated row = 100%'
    const subtitle=ctx.layerLink?`Share of ${count(link.ids.length)} ${link.layer} cases`:part?`Share of ${count(link.ids.length)} ${ctx.relation==='next'?'transitions':'windows'} in ${lane(ctx,link.from)}`:
      spatial?ctx.relation==='distance'?'Farther apart -> darker':'More overlap -> darker':rowLabel
    const body=[label(center,14,subtitle,w<335?10:11,part?token('violet'):token('muted'),'font-weight="600"'),
      label(center,h-6,caption(ctx,side),w<320?9:11,token('ink')),
      label(11,top+height*rows.length/2,identity,10,token('ink'),`transform="rotate(-90 11 ${top+height*rows.length/2})"`)]
    const short=(s,pixels)=>{
      const max=Math.max(3,Math.floor(pixels/(size*.62)))
      if(s.length<=max)return s
      return s.match(/\d+$/)?.[0]||s.slice(0,max-1)+'.'
    }
    columns.forEach((j,x)=>body.push(label(left+width*(x+.5),h-25,short(names[j],width-2),Math.min(size+1,11),token('ink'))))
    rows.forEach((i,rank)=>{
      const y=top+rank*height
      body.push(label(left-5,y+height/2+3,short(ctx.names[i],left-25),Math.min(size+1,11),token('ink'),'text-anchor="end"'))
      columns.forEach((j,column)=>{
        const raw=cells[i][j]
        const key=Links.key(i,j)
        const cell=part?link.lookup.get(key):raw
        const {items,value}=cell
        const x=left+column*width
        const inverse=ctx.relation==='method'&&link?.to===side
        const selected=part?link.group?.key===key:inverse?ctx.link.codes.includes(Links.key(j,i)):
          link?.from===side&&ctx.link.codes.includes(key)
        const dim=part&&link.group?!items.some(r=>shown.has(r.id)):
          !link&&ctx.selection&&!items.some(r=>(ctx.relation==='next'&&ctx.selectedEdges||ctx.selection).has(r.id))
        const strength=Math.sqrt((value??0)/max)
        const full=value==null?'-':distance?value.toFixed(2):pct(value)
        const compact=value!=null&&!distance&&width<36?(value>0&&value<1?'<1%':value<100&&value>99?'>99%':`${Math.round(value)}%`):full
        const desc=spatial?`${raw.sizes.join(' and ')} windows | select both states`:
          `${count(items.length)} / ${count(cell.total)} ${part?'selected cases':'eligible windows in row'}`
        const tip=`${phrase(ctx,key)} | ${full}&#10;${desc}${part?`&#10;${pct(raw.value)} of this row in the full sample`:''}`
        const color=part||distance?token('violet'):token('accent')
        const attrs=items.length?`data-items="${items.map(r=>r.id).join(',')}" role="button" tabindex="0" aria-pressed="${!!selected}" aria-label="${tip}"`:''
        const edge=selected?`stroke="${token('ink')}" stroke-width="2.5"`:''
        const intensity=value==null?.02:.055+.91*strength
        body.push(`<g><rect x="${x+1}" y="${y+1}" width="${Math.max(1,width-2)}" height="${Math.max(1,height-2)}" rx="3" fill="${color}" fill-opacity="${dim?intensity*.24:intensity}" ${attrs} data-pick="cell-${key}" data-tip="${tip}" ${edge}/>`,
          selected?`<rect x="${x+3}" y="${y+3}" width="${width-6}" height="${height-6}" rx="2" fill="none" stroke="white" pointer-events="none"/>`:'',
          label(x+width/2,y+height/2+size*.34,width<20||height<12?'':compact,size,dim?token('muted'):intensity>.82?'white':token('matrix-ink'),'pointer-events="none"'),'</g>')
      })
    })
    return {body:body.join('')}
  }

  function tools(ctx) {
    const left=ctx.layerMode&&ctx.linked&&['next','cross'].includes(ctx.relation)?'Blue = row % | Purple = selection %':ctx.linked?.distribution.length?'Purple = % of selection':ctx.relation==='distance'?'Lower = closer':
      ctx.relation==='similarity'?'Higher = more overlap':'Row percentages'
    return [`<span>${left}</span>`, '']
  }
  function finding(ctx) {
    const ref=ctx.linked
    if(!ref){
      if(ctx.relation==='next'){
        const total=ctx.results[0].cells.reduce((s,r)=>s+r[0].total,0)
        const note=ctx.selection?.size
          ?'Selection highlighted'
          :ctx.scope?'Both windows in sample':
            'Within recordings'
        return total?`<strong>${count(total)} eligible transitions</strong> ${note}`:'No consecutive windows in this sample'
      }
      if(ctx.relation==='method')return 'Left: A to B / Right: B to A'
      if(ctx.relation==='cross')return 'Row and column states at the same time'
      return `${Demo.layers[ctx.layer].axes.join(' x ')}`
    }
    const {from,to,ids,distribution}=ref
    const first=ctx.link.codes[0],cell=Links.at(ctx.results[from],first)
    const title=ctx.link.codes.length===1?phrase(ctx,first):`${ctx.link.codes.length} cells`
    const base=ctx.results[from].spatial?`${count(ids.length)} windows in union`:
      ctx.link.codes.length===1?`${count(ids.length)} / ${count(cell.total)} | ${pct(cell.value)}`:`${count(ids.length)} cases`
    if(ctx.relation==='method'&&ctx.link.codes.length===1){
      const [i,j]=Links.pair(first),other=ctx.results[to].cells[j][i]
      return `<strong>${lane(ctx,from)} | ${ctx.names[i]} -> ${lane(ctx,to)} | ${ctx.names[j]}</strong> ${base}`+
        `<span class="rel-peer">Reverse | ${count(ids.length)} / ${count(other.total)} | ${pct(other.value)}</span>`
    }
    const top=distribution[0]
    const peer=top?`<span class="rel-peer">Most frequent in ${lane(ctx,to)} | ${phrase(ctx,top.key)} <b>${count(top.n)} / ${count(ids.length)} | ${pct(top.value)}</b></span>`:''
    return `<strong>${lane(ctx,from)} | ${title}</strong> ${base}${peer}`
  }
  return {controls,caption,matrix,tools,finding,phrase,subjects,lane,count,pct,cols,conditional}
})()

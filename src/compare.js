const Compare = (() => {
  const hasLayer=key=>Object.hasOwn(Demo.layers,key)
  const views = SocoBuiltins.filter(m=>m.type==='view').map(m=>m.key)
  const titles = views.map(key=>{const m=SocoBuiltins.find(m=>m.key===key);return m.clips?.title||m.title})

  function setCompare(settings, enabled) {
    if (enabled === (settings.runs.length === 2)) return
    if (enabled) settings.runs.push(settings.alternate)
    else settings.alternate = settings.runs.pop()
  }

  function chooseMethod(settings, side, next) {
    const {runs} = settings
    if (next === runs[1-side]) runs.reverse()
    else {
      if (runs.length === 1 && next === settings.alternate) settings.alternate = runs[0]
      runs[side] = next
    }
  }

  function sample(row, layer, mouse, pairIndex, groupIndex=Demo.groupIndex) {
    const index=layer==='individual'?mouse:layer==='pair'?pairIndex:groupIndex
    return ObservationWindows.sample(row,layer,index??0)
  }

  function pairRows(data, settings) {
    return ObservationWindows.compile(Demo,settings,data)
  }

  function legendSide(ctx) {
    if (ctx.runs.length !== 2 || !ctx.hidden?.size) return 0
    return ctx.clusterOrigin?.run === ctx.runs[1] ? 1 : 0
  }

  function splitSelection(ctx) {
    const {runs,rows,selection,brushRun,view,query}=ctx
    if (runs.length!==2 || !selection?.size || !(view==='clusters'||view==='details'&&query.chart==='points')) return null
    const from=runs.indexOf(brushRun)
    if (from<0) return null
    const to=1-from
    const counts=new Map()
    let total=0
    for (const row of rows) {
      if (!selection.has(row.id)) continue
      const code=row.labels[to]
      counts.set(code,(counts.get(code)||0)+1)
      total++
    }
    if (!total) return null
    const groups=Array.from(counts,([code,n])=>({code,n,percent:100*n/total}))
    groups.sort((a,b)=>b.n-a.n||a.code-b.code)
    return {from,to,total,groups}
  }

  function representative(rows, scales) {
    if (!rows.length) return null
    rows=rows.filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y))
    if(!rows.length)return null
    const centroid = Stats.center(rows)
    const score = row => Stats.distance(row,centroid,scales)
    return rows.reduce((a,b)=>score(a)<=score(b) ? a : b)
  }

  function targetOf(ctx) {
    const {layer,mouse,pairIndex,crossLayer,crossIndex}=ctx
    const target=hasLayer(crossLayer)&&crossLayer!==layer?crossLayer:
      ['pair','individual','group'].find(key=>key!==layer&&hasLayer(key))
    const index=target==='group'?ctx.groupIndex||0:target===crossLayer&&crossIndex!=null?crossIndex:target==='pair'?pairIndex:mouse
    return {target,index}
  }

  function matrix(ctx,side) {
    const {layers}=Demo
    const {layer,runs,relation}=ctx
    const spatial=relation==='similarity'||relation==='distance'
    const position=r=>{
      const point=ObservationWindows.side(r,side)
      return layers[layer].numeric===1?{...point,y:0}:point
    }
    const project=rows=>rows.map(position).filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y))
    const rows=Demo.common&&spatial?project(ctx.rows):ctx.rows
    const base=ctx.available||ctx.all||ctx.rows
    const ref=Demo.common&&spatial?project(base):base
    const scales=Demo.common&&spatial?Stats.scale(ref):ctx.scales
    const cross=relation==='cross',method=relation==='method'
    const {target,index}=cross?targetOf(ctx):{target:layer}
    const groups=layers[layer].names.map((_,i)=>rows.filter(row=>row.labels[side]===i))
    const similarity=relation==='similarity'
    const grid=spatial?Stats.quantileGrid(ref,ctx.gridSize||12):null
    const profiles=spatial?groups.map(g=>Stats.density(g,grid)):[]
    const centers=spatial?groups.map(g=>g.length?Stats.center(g):null):[]
    const member=relation==='next'?new Map(rows.map(r=>[r.id,r])):null
    const cells=groups.map((group,i)=>{
      if (spatial) return groups.map((other,j)=>{
        const empty=!group.length||!other.length
        const value=empty?null:similarity?Stats.overlap(profiles[i],profiles[j]):
          Stats.distance(centers[i],centers[j],scales)
        return {value,items:empty?[]:i===j?group:group.concat(other),sizes:[group.length,other.length]}
      })
      const buckets=layers[target].names.map(()=>[])
      let total=0
      for (const row of group) {
        let column
        if(cross)column=ObservationWindows.sample(Demo.data[row.id],target,index)?.states[runs[side]]
        else if(method)column=row.labels[1-side]
        else{
          const next=member.get(row.nextId)
          if(!next||ctx.edgeScope&&!ctx.edgeScope.has(row.id))continue
          column=next.labels[side]
        }
        if(column==null)continue
        buckets[column].push(row)
        total++
      }
      return buckets.map(items=>({value:total?100*items.length/total:null,items,total}))
    })
    return {cells,target,index,spatial,grid,profiles,centers}
  }

  function nextItem(rows, id, direction) {
    if (!rows.length) return null
    if (direction > 0) return rows.find(row => row.id > id) ?? rows[0]
    return rows.findLast(row => row.id < id) ?? rows.at(-1)
  }

  return {views,titles,get layerKeys(){return Object.keys(Demo.layers)},hasLayer,get canCross(){return Object.keys(Demo.layers).length>1},setCompare,chooseMethod,sample,pairRows,legendSide,splitSelection,representative,targetOf,matrix,nextItem}
})()

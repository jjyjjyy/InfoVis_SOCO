const LayerMode=(()=>{
  const active=s=>!!s.layerMode&&s.view!=='analysis'&&s.runs.length===1
  const subjects=s=>({individual:s.mouse,pair:s.pairIndex,group:s.groupIndex||0})
  const prefs=s=>({domains:s.domains,viewRange:s.viewRange,focusScale:s.focusScale,tsneRange:s.tsneRange,tsneCentral:s.tsneCentral,query:s.query})
  function defaults(layer){
    const {x,y}=Demo.layers[layer]
    return {domains:{x,y},viewRange:null,focusScale:false,query:initialQuery(layer)}
  }
  function start(s){
    if(!Compare.canCross||s.view==='analysis')return
    Compare.setCompare(s,false)
    if(s.relation==='method')s.relation='next'
    s.layerMode={keys:[...Compare.layerKeys],settings:{}}
    s.hidden.clear()
    s.differences=false
    s.brushRun=null
  }
  function stop(s){
    if(!s.layerMode)return
    s.layerMode=null
    if(!Demo.common&&!Demo.pairs[s.pairIndex].includes(s.mouse)){
      if(s.layer==='pair')s.mouse=Demo.pairs[s.pairIndex][0]
      else s.pairIndex=Demo.pairs.findIndex(pair=>pair.includes(s.mouse))
    }
  }
  function focus(s,layer){
    if(!active(s)||!s.layerMode.keys.includes(layer)||layer===s.layer)return false
    const saved=s.layerMode.settings,chart=s.query.chart
    if(s.relation==='cross')s.crossLayer=s.layer
    saved[s.layer]=prefs(s)
    Object.assign(s,prefs(saved[layer]||defaults(layer)),{layer})
    delete saved[layer]
    s.query.chart=chart
    s.condition.code=Math.min(s.condition.code,Demo.layers[layer].names.length-1)
    s.hidden.clear()
    return true
  }
  function toggle(s,key){
    if(!active(s)||!Compare.hasLayer(key))return
    const {keys}=s.layerMode
    if(keys.includes(key)){
      if(keys.length===2)return
      if(s.layer===key)focus(s,keys.find(k=>k!==key))
      s.layerMode.keys=keys.filter(k=>k!==key)
    }else s.layerMode.keys=Compare.layerKeys.filter(k=>k===key||keys.includes(k))
  }
  function cross(s){
    const {keys}=s.layerMode
    if(!keys.includes(s.crossLayer)||s.crossLayer===s.layer)s.crossLayer=keys.find(k=>k!==s.layer)
    s.crossIndex=subjects(s)[s.crossLayer]
  }
  function peer(s,layer){
    const settings=s.layerMode.settings[layer]??defaults(layer)
    const ctx={...s,...prefs(settings),layer,link:null,linked:null,pick:null,hidden:new Set(),points:[],
      query:{...settings.query,chart:s.query.chart},names:Demo.layers[layer].names,
      crossLayer:s.layer,crossIndex:subjects(s)[s.layer]}
    ctx.all=Compare.pairRows(Demo.data,ctx)
    ctx.available=ObservationWindows.available(ctx)
    ctx.rows=s.scope?ctx.available.filter(r=>s.scope.has(r.id)):ctx.available
    ctx.scales=Stats.scale(s.detailBase?ctx.rows:ctx.available)
    ctx.results=Analysis.calculate(ctx)
    return ctx
  }
  function linkedCells(s,ctx){
    if(!s.linked||s.view!=='relationships'||!['next','cross'].includes(s.relation))return null
    const {cases:ids}=s.linked
    const source=new Set(ids)
    const lookup=new Map(Links.entries(ctx.results[0]).map(({key,cell})=>{
      const items=cell.items.filter(r=>source.has(r.id))
      return [key,{items,value:100*items.length/ids.length,total:ids.length}]
    }))
    return {ids,lookup,layer:Demo.layers[s.layer].title}
  }
  function shares(ctx){
    const counts=ctx.names.map(()=>0)
    let n=0
    for(const row of ctx.rows)if(!ctx.selection||ctx.selection.has(row.id)){
      counts[row.labels[0]]++
      n++
    }
    return counts.map((count,code)=>({code,count,n,percent:n?100*count/n:null}))
  }
  function selectState(ctx,code,extend){
    const ids=ctx.rows.filter(r=>r.labels[0]===code).map(r=>r.id)
    if(!ctx.selection)return ids
    if(!extend)return ctx.selection.size===ids.length&&ids.every(id=>ctx.selection.has(id))?[]:ids
    const combined=new Set(ctx.selection)
    const remove=ids.every(id=>combined.has(id))
    for(const id of ids){
      if(remove)combined.delete(id)
      else combined.add(id)
    }
    return [...combined].sort((a,b)=>a-b)
  }
  return {active,subjects,prefs,start,stop,focus,toggle,cross,peer,shares,linkedCells,selectState}
})()

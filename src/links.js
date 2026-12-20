const Links=(()=>{
  const subject=ctx=>ctx.layer==='group'?ctx.groupIndex||0:ctx.layer==='pair'?ctx.pairIndex:ctx.mouse
  const topic=ctx=>{
    const {target,index}=Compare.targetOf(ctx)
    const dest=ctx.relation==='cross'?`${target}.${index}`:ctx.relation==='method'?ctx.runs.slice().sort().join('.'):''
    return `${ctx.layer}.${subject(ctx)}.${ctx.relation}.${dest}`
  }
  const key=(i,j)=>`${i}-${j}`
  const pair=code=>code.split('-').map(Number)
  const at=(result,code)=>{
    const [a,b]=pair(code)
    return result.cells[a]?.[b]
  }
  const entries=result=>result.cells.flatMap((row,i)=>row.map((cell,j)=>({i,j,key:key(i,j),cell})))
  function pick(ctx,side,code,add) {
    const old=ctx.link,run=ctx.runs[side]
    const codes=new Set(add&&old?.run===run&&old.topic===topic(ctx)?old.codes:[])
    if(codes.has(code))codes.delete(code)
    else codes.add(code)
    return codes.size?{run,topic:topic(ctx),codes:[...codes],filter:null}:null
  }
  const next=(id,rows)=>Demo.common?(rows||state.all)[id]?.nextId:id+1
  const windows=(ids,rows)=>new Set(ids.flatMap(i=>[i,next(i,rows)]).filter(Number.isInteger))
  function derive(ctx) {
    const {link,runs,results,relation}=ctx
    if(!link||link.topic!==topic(ctx)||ctx.view!=='relationships')return null
    const from=runs.indexOf(link.run)
    if(from<0)return null
    const to=1-from,src=results[from],dst=results[to]
    const chosen=link.codes.map(code=>at(src,code)).filter(Boolean)
    const source=new Set(chosen.flatMap(c=>c.items.map(r=>r.id)))
    if(!source.size)return null
    const ids=[...source].sort((a,b)=>a-b)
    const conditional=dst&&(relation==='next'||relation==='cross')
    const counts=conditional?entries(dst).map(({key,cell})=>{
      const items=cell.items.filter(r=>source.has(r.id))
      return {key,items,n:items.length,total:ids.length,value:100*items.length/ids.length}
    }):[]
    const distribution=counts.filter(c=>c.n).sort((a,b)=>b.n-a.n)
    const origins=new Map()
    if(conditional)for(const code of link.codes){
      for(const item of at(src,code)?.items||[])origins.set(item.id,code)
    }
    const changed=distribution.flatMap(g=>g.items.filter(r=>origins.get(r.id)!==g.key)).sort((a,b)=>a.id-b.id)
    const group=link.filter==='different'&&changed.length?{key:'different',items:changed,n:changed.length}:
      distribution.find(c=>c.key===link.filter)
    const cases=group?group.items.map(r=>r.id):ids
    const selected=relation==='next'?windows(cases,ctx.all):new Set(cases)
    return {from,to,ids,cases,selected,source,distribution,different:changed.length,lookup:new Map(counts.map(c=>[c.key,c])),group}
  }
  function range(id,seconds) {
    const row=Demo.data[id],boundary=row.b??(row.i+1)*Demo.step
    return {ep:row.ep,boundary,lo:Math.max(0,boundary-seconds),hi:Math.min(Demo.common?Demo.recordings[row.ep].duration:Demo.duration,boundary+seconds)}
  }
  function isEdge(id,rows) {
    const end=next(id,rows)
    return Number.isInteger(id)&&id>=0&&Number.isInteger(end)&&end<Demo.data.length&&Demo.data[id].ep===Demo.data[end].ep
  }
  function valid(o) {
    const needEdges=o.edgeScope||o.selectedEdges||o.reviewId!=null||o.link?.id!=null
    const rows=Demo.common&&needEdges?StudyProject.compile(Demo,o):null
    for(const [ids,windows] of [[o.edgeScope,o.scope],[o.selectedEdges,o.selection]]){
      if(ids==null)continue
      if(!Array.isArray(ids)||!Array.isArray(windows)||new Set(ids).size!==ids.length)return false
      const scope=new Set(windows)
      if(!ids.every(i=>isEdge(i,rows)&&scope.has(i)&&scope.has(next(i,rows))))return false
    }
    if(o.reviewId!=null&&!isEdge(o.reviewId,rows))return false
    if(o.relation==='method'&&o.runs.length!==2)return false
    if(o.relation==='cross'&&!Compare.canCross)return false
    if(o.crossLayer!=null&&(!Object.keys(Demo.layers).includes(o.crossLayer)||
      !Number.isInteger(o.crossIndex)||o.crossIndex<0||o.crossIndex>=(Demo.layers[o.crossLayer].entities?.length??({individual:4,pair:6,group:1})[o.crossLayer])))return false
    if(o.gridSize!=null&&![6,12,24].includes(o.gridSize))return false
    if(o.radius!=null&&![1,3,5,10].includes(o.radius))return false
    const a=o.link,code=v=>typeof v==='string'&&/^\d{1,2}-\d{1,2}$/.test(v)
    return a==null||Number.isInteger(a.run)&&o.runs.includes(a.run)&&typeof a.topic==='string'&&
      Array.isArray(a.codes)&&a.codes.length>0&&a.codes.length<=256&&a.codes.every(code)&&
      (a.filter==null||a.filter==='different'||code(a.filter))&&(a.id==null||isEdge(a.id,rows))
  }
  return {subject,topic,key,pair,at,entries,pick,derive,windows,next,range,isEdge,valid}
})()

const Samples=(()=>{
  const copy=ids=>ids?[...ids]:null
  const restore=ids=>ids?new Set(ids):null
  function origin(ctx,side){
    return {layer:ctx.layer,subject:Links.subject(ctx),run:ctx.runs[side],panel:ctx.panel??null}
  }

  function mark(s,side){
    s.clusterOrigin=s.view==='clusters'&&s.selection?.size?origin(s,side):null
  }

  function sourceSide(ctx){
    const base=ctx.detailBase,from=base?.origin
    if(!from||!(base.direct||ctx.layerMode||ctx.runs.length>1))return -1
    if((from.panel??null)!==(ctx.panel??null)||from.layer!==ctx.layer||from.subject!==Links.subject(ctx))return -1
    return ctx.runs.indexOf(from.run)
  }

  function sourceIds(base){
    return restore(base.context??base.scope)
  }

  function sourceRows(ctx){
    const ids=sourceIds(ctx.detailBase)
    const rows=ctx.available||ctx.all
    return ids?rows.filter(r=>ids.has(r.id)):rows
  }

  function baseline(s){
    return {scope:copy(s.scope),edgeScope:copy(s.edgeScope)}
  }

  function choose(s,ctx,side,ids,extend=false){
    const previous=s.detailBase
    const same=previous&&sourceSide(ctx)===side
    const next=new Set(ids)
    if(!next.size)return false
    if(same){
      const included=ids.every(id=>s.scope.has(id))
      if(extend){
        const union=new Set(s.scope)
        for(const id of next){
          if(included)union.delete(id)
          else union.add(id)
        }
        if(!union.size)return false
        s.selection=union
      }else{
        if(included&&next.size===s.scope.size)return false
        s.selection=next
      }
    }else s.selection=next
    const context=same?previous.context:previous?copy(s.scope):null
    const from=origin(ctx,side)
    s.detailBase={...(previous||baseline(s)),origin:from,direct:true,context}
    s.clusterOrigin=from
    s.edgeScope=restore(s.detailBase.edgeScope)
    restrict(s)
    return true
  }

  function restrict(s){
    if(s.selectedEdges)s.edgeScope=new Set(s.selectedEdges)
    else if(s.edgeScope)s.edgeScope=new Set([...s.edgeScope].filter(id=>s.selection.has(id)&&s.selection.has(Demo.common?s.all[id]?.nextId:id+1)))
    s.scope=new Set(s.selection)
  }

  function clearFilters(s){
    const reset=(ctx,key)=>{
      const codes=Demo.layers[key].names.map((_,i)=>i)
      Object.assign(ctx.query,{low:'',high:'',codes,contrast:codes.slice(0,2)})
    }
    reset(s,s.layer)
    for(const [key,ctx] of Object.entries(s.layerMode?.settings||{}))reset(ctx,key)
  }

  function release(s){
    if(!s.detailBase)return
    s.scope=restore(s.detailBase.scope)
    s.edgeScope=restore(s.detailBase.edgeScope)
    s.detailBase=null
  }

  function visit(s,view){
    if(s.view===view)return
    if(s.view==='details')release(s)
    if(s.view==='clusters'&&view==='details'&&s.selection?.size){
      s.detailBase={...baseline(s),origin:s.clusterOrigin}
      restrict(s)
      clearFilters(s)
    }
    s.view=view
  }

  function valid(s,ids){
    const base=s.detailBase
    for(const origin of [s.clusterOrigin,base?.origin]){
      if(origin==null)continue
      if(origin.panel!=null&&(typeof origin.panel!=='string'||!origin.panel.length||origin.panel.length>128))return false
      const n=Demo.common?Demo.layers[origin.layer]?.entities.length:origin.layer==='individual'?Demo.mice.length:origin.layer==='pair'?Demo.pairs.length:1
      if(!Compare.hasLayer(origin.layer)||!Number.isInteger(origin.subject)||origin.subject<0||origin.subject>=n||
        !Number.isInteger(origin.run)||!Demo.methods[origin.run])return false
    }
    if(base==null)return true
    if(s.view!=='details'||!s.scope?.length||!ids(base.scope)||!Links.valid({layer:s.layer,runs:s.runs,mouse:s.mouse,pairIndex:s.pairIndex,groupIndex:s.groupIndex,scope:base.scope,edgeScope:base.edgeScope}))return false
    if(base.direct!=null&&typeof base.direct!=='boolean')return false
    const parent=restore(base.scope)
    if(base.context!=null&&(!ids(base.context)||parent&&!base.context.every(id=>parent.has(id))))return false
    const source=sourceIds(base)
    return !source||s.scope.every(id=>source.has(id))
  }
  return {mark,choose,sourceSide,sourceIds,sourceRows,visit,release,restrict,valid}
})()

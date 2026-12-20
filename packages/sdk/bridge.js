const SocoSDK=(()=>{
  let store=SocoData.create(Demo,Tracks,activeDataset)
  const bus=new EventTarget()
  const emit=(type,detail)=>bus.dispatchEvent(new CustomEvent(type,{detail}))
  let previous={},sql,parquet
  const profileName=SocoViews.clips?'clips':activeDataset
  function canQuery(){
    if(Demo.common||!localPreview)return Promise.resolve(false)
    if(!parquet)parquet=Promise.all(['data/db/'+profileName+'/dataset.json','data/engine/sql.js'].map(file=>fetch(file,{method:'HEAD'})))
      .then(responses=>responses.every(r=>r.ok)).catch(()=>false)
    return parquet
  }
  function notify(){
    if(!state.active)return
    const now={time:state.active.id,selection:state.selection,scope:state.scope,view:state.view,
      subjects:[state.layer,state.mouse,state.pairIndex].join('/'),runs:state.runs.join('/'),viewport:JSON.stringify([state.viewRange,state.domains])}
    for(const key of Object.keys(now))if(now[key]!==previous[key])emit(key,key==='time'?store.windows[now.time].time_key:null)
    previous=now
  }
  function loadSQL(){
    if(Demo.common)throw Error('No Parquet store for this file.')
    if(!localPreview)throw Error('This copy uses the bundled observation table.')
    if(!sql)sql=new Promise((ok,fail)=>{
      if(window.SocoSql)return ok()
      const script=document.createElement('script')
      script.src='data/engine/sql.js'
      script.onload=ok
      script.onerror=()=>fail(Error('Build the SQL engine first.'))
      document.head.append(script)
    }).then(()=>window.SocoSql(document.baseURI,profileName,store.metadata)).catch(err=>{sql=null;throw err})
    return sql
  }
  function bind(c,signal,changed,panel){
    const pinned=c.mode==='pin'
    const free=c.mode==='independent'
    const layer=c.layer||state.layer
    const index=layer==='individual'?(c.mouse??state.mouse):layer==='pair'?(c.pairIndex??state.pairIndex):state.groupIndex||0
    const runs=pinned?(c.fixedRuns||[c.method??state.runs[0]]):state.runs
    const methods=runs.map(i=>store.metadata.runs[i])
    const edgeSet=pinned?c.pinnedEdges:free?null:c.mode==='filter'&&state.selectedEdges?state.selectedEdges:state.edgeScope
    const linked=state.view==='details'&&!pinned&&!free&&!!panel
    const detail=linked?{panel,layer,mouse:index,pairIndex:index,runs,detailBase:state.detailBase}:null
    const original=linked&&Samples.sourceSide(detail)>=0
    const ids=original?Samples.sourceIds(state.detailBase):pinned?c.pinned:free?null:
      c.mode==='filter'&&state.selection?state.selection:state.scope
    let all=ids==null?store.windows.map(w=>w.id):[...ids].sort((a,b)=>a-b)
    if(Demo.common)all=all.filter(id=>{
      const w=Demo.data[id],pt=w&&store.sample(w,layer,index)
      return pt&&(state.recording==null||state.recording===w.ep)&&runs.every(i=>pt.states[i]!=null)
    })
    const selection=new Set(free||pinned?[]:state.selection)
    const selectIds=(ids,source,boundaries)=>{
      const allowed=linked?new Set(all):state.scope
      const valid=[...new Set(ids)].filter(n=>store.windows[n]&&(!allowed||allowed.has(n)))
      if(!valid.length||signal.aborted)return
      if(linked)return selectDetail(detail,valid,null,0)
      Review.forget()
      state.selection=new Set(valid)
      state.clusterOrigin=null
      state.selectedEdges=boundaries?new Set(boundaries.filter(id=>state.selection.has(id)&&state.selection.has(Links.next(id)))):null
      state.brushRun=null
      state.source=source
      state.points=[]
      state.pick=null
      if(state.selectedEdges?.size&&state.view==='relationships'&&state.relation==='next'){
        Review.panelTransitions([...state.selectedEdges])
        return
      }
      jump(state.selectedEdges?.size?Links.next([...state.selectedEdges][0]):valid[0],null,true)
    }
    const opt={layer,index,ids:all}
    const geo=store.metadata
    return {
      sdk:1,signal,layer,index,methods,subject:Demo.common?Demo.entityNames(layer)[index]:geo.sets[layer][index].map(subjectName).join(' + '),names:layers[layer].names.slice(),colors:Charts.palette(layer+(Demo.real?'-recorded':'')),
      data:{
        dataset:geo.id,features:geo.features[layer],step:geo.step,recordings:geo.recordings,
        query:(opts={})=>store.query({...opt,...opts}),
        hasPositionColumns:!!Demo.layers[layer].spatial,
        position:k=>store.position(k,layer,index),
        canQuery,
        async profile(feature){
          if(!geo.features[layer].some(f=>f.feature_id===feature))throw Error('Feature unavailable')
          const db=await loadSQL()
          const entities=geo.recordings.map((_,i)=>store.entity(i,layer,index))
          return Promise.all(methods.map(m=>db.profile(all,m.run_id,entities,feature)))
        }
      },
      time:{get id(){return state.active.id},get ep(){return state.ep},get key(){return store.windows[state.active.id].time_key},get seconds(){return state.time},seek(id){if(!signal.aborted&&store.windows[id])jump(id,null,true)},play(){if(!player.playing)Review.play()},
        playClip(first,last){
          const a=store.windows[first],b=store.windows[last]
          if(signal.aborted||!a||!b||a.ep!==b.ep||first>last)return
          Review.forget()
          jump(first,null,true)
          player.toggle((b.end_us-geo.recordings[b.ep].origin_us)/1e6)
        }
      },
      scope:{ids:all,source:original,compareFull:linked&&!original&&all.length<store.windows.length,
        edges:edgeSet?new Set(edgeSet):null,apply(){if(state.selection?.size)el('apply-sample').click()}},
      viewport:{get domains(){return structuredClone(state.domains)},get chart(){return structuredClone(state.viewRange)}},
      transition:c.kind==='soco.transitions'&&!free&&!pinned&&state.view==='relationships'&&state.relation==='next'?{
        source:state.linked?.from,
        filter(key){if(!signal.aborted&&state.linked)Review.selectCell(state.linked.to,key)},
        review(id){if(!signal.aborted&&Links.isEdge(id))Review.inspect(id)}
      }:null,
      selection:{ids:selection,edges:!free&&!pinned&&state.selectedEdges?new Set(state.selectedEdges):null,set:selectIds,clear(){el('reset-choice').click()}},
      session:{settings:structuredClone(c.settings||{}),save(opts){if(!signal.aborted){c.settings=structuredClone(opts);changed()}}},
      events:{subscribe(name,fn){bus.addEventListener(name,fn,{signal})}},
      exportRows(name,columns,rows){
        const quote=v=>'"'+String(v).replaceAll('"','""')+'"'
        const csv=[columns,...rows].map(row=>row.map(quote).join(',')).join('\r\n')
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
        link.download=name+'.csv'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),2000)
      }
    }
  }
  function reset(){
    store=Demo.store||SocoData.create(Demo,Tracks,activeDataset)
    previous={}
  }
  return {get store(){return store},reset,bind,notify,emit}
})()

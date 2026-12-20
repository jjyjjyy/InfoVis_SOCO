const StudySource=(()=>{
  const $=id=>document.getElementById(id)
  const slot=key=>({individual:'mouse',pair:'pairIndex',group:'groupIndex'})[key]
  const description=()=>Demo.episodes+' recording'+(Demo.episodes===1?'':'s')+' | '+Demo.table.observations.toLocaleString('en-US')+' observations | '+(Demo.regular?Demo.step+' s windows':'Variable windows')
  const index=(ctx,key)=>ctx[slot(key)]||0
  function enable(node,yes,why){
    node.disabled=!yes
    node.title=yes?'':why
  }
  function setFields(ctx){
    const l=layers[ctx.layer]
    const select=$('st-recording')
    if(select.dataset.study!==activeDataset){
      select.dataset.study=activeDataset
      select.replaceChildren(new Option('All recordings',''),...Demo.recordings.map(r=>new Option(r.recording_id,r.ep)))
    }
    select.value=ctx.recording??''
    for(const axis of ['x','y']){
      const node=$('axis-'+axis)
      const visible=ctx.view==='clusters'&&!LayerMode.active(ctx)&&!ClusterProjection.active(ctx)
      node.parentElement.hidden=!visible
      if(!visible)continue
      const labels=document.createElement('template')
      labels.innerHTML=Summary.menu('dummy','',l.measures,l.coords?.[axis]||axis)
      node.replaceChildren(...labels.content.querySelectorAll('option'))
      node.value=l.coords?.[axis]||axis
      enable(node,l.numeric>0,'No numeric measurements. Showing duration and start time.')
    }
    $('study-coverage').textContent=ctx.view==='clusters'&&!l.numeric&&!ClusterProjection.active(ctx)?'No measures. Points show duration and start time.':
      ctx.runs.length>1?'Only windows assigned by both models.':''
    for(const option of $('episode').options)option.disabled=ctx.recording!=null&&+option.value!==ctx.recording
  }
  function prepare(ctx){
    const layer=layers[ctx.layer]
    const valid=layer.methods
    if(!valid.includes(ctx.runs[0]))ctx.runs[0]=valid[0]
    ctx.runs=ctx.runs.filter((r,i,all)=>valid.includes(r)&&all.indexOf(r)===i)
    if(!valid.includes(ctx.alternate)||ctx.alternate===ctx.runs[0])ctx.alternate=valid.find(i=>i!==ctx.runs[0])??ctx.runs[0]
    const recs=ctx.recording==null?Demo.recordings:[Demo.recordings[ctx.recording]]
    for(const k of Compare.layerKeys){
      const allowed=layers[k].entities.map((_,i)=>recs.some(r=>ctx.runs.every(run=>r.slots[k][i].has(run))))
      if(!allowed[index(ctx,k)]&&allowed.includes(true))ctx[slot(k)]=allowed.indexOf(true)
      if(k===ctx.layer)ctx.subjectsAvailable=allowed
    }
    Demo.groupIndex=ctx.groupIndex||0
    const cross=Compare.layerKeys.filter(k=>layers[k].methods.includes(ctx.runs[0]))
    if(ctx.runs.length===1){
      const ids=codes(ctx.layer,ctx.runs[0])
      if(!ctx.query.contrast.every(i=>ids.includes(i)))ctx.query.contrast=ids.filter(i=>ctx.query.codes.includes(i)).slice(0,2)
    }
    if(ctx.layerMode){
      ctx.layerMode.keys=ctx.layerMode.keys.filter(k=>cross.includes(k))
      if(ctx.layerMode.keys.length<2)ctx.layerMode=null
    }
    if(ctx.relation==='cross'){
      const peer=cross.find(k=>k!==ctx.layer)
      if(!peer)ctx.relation='next'
      else if(!cross.includes(ctx.crossLayer)||ctx.crossLayer===ctx.layer){
        ctx.crossLayer=peer
        ctx.crossIndex=index(ctx,peer)
      }
    }
    if(!layer.numeric&&['similarity','distance'].includes(ctx.relation))ctx.relation='next'
    ctx.crossKeys=cross
    setFields(ctx)
  }
  function codes(layer,run){
    const info=layers[layer]
    const names=info.runNames.get(run)
    return info.stateIds.flatMap((s,i)=>names?.has(s)?[i]:[])
  }
  function reason(id){
    const layer=layers[state.layer]
    if(id==='soco.spatial'&&!layer.spatial&&!Demo.media.get(state.ep)?.position)
      return 'Spatial occupancy needs normalized pos_x and pos_y for this layer.'
    if(id==='soco.profile'&&!layer.numeric)return 'State profiles need a numeric measurement.'
    if(id==='soco.transitions'&&!state.available.some(r=>r.nextId!=null))return 'No consecutive windows for this subject.'
    return ''
  }
  function actions(ctx){
    const l=layers[ctx.layer]
    for(const option of $('subject').options)option.disabled=!ctx.subjectsAvailable[+option.value]
    enable($('compare'),l.methods.length>1,'A second model is required for this layer.')
    if(ctx.crossKeys.length<2)enable($('compare-layers'),false,'This model contains only one layer.')
    for(const b of document.querySelectorAll('[data-layer]')){
      if(LayerMode.active(ctx)&&!ctx.crossKeys.includes(b.dataset.layer))enable(b,false,'Layer unavailable for this model.')
    }
    if(ctx.view!=='relationships')return
    const shared=ctx.crossKeys.some(k=>k!==ctx.layer&&ctx.available.some(r=>{
      const win=Demo.data[r.id]
      const list=k==='individual'?win.mice:k==='pair'?win.pairs:win.groups
      return list.some(point=>point?.states[ctx.runs[0]]!=null)
    }))
    for(const b of document.querySelectorAll('#query [data-relation]')){
      if(b.dataset.relation==='next'){
        const warning=reason('soco.transitions')
        enable(b,!warning,warning)
      }
      if(b.dataset.relation==='method'&&l.methods.length<2)enable(b,false,'A second model is required.')
      if(b.dataset.relation==='cross')enable(b,shared,'A second layer with matching time windows is required.')
      if(b.dataset.relation==='similarity'&&!l.numeric)enable(b,false,'Add numeric features for distribution or centroid comparisons.')
    }
  }
  function at(ctx,t){
    const rec=Demo.recordings[ctx.ep]
    const windows=ctx.timeline?.[ctx.ep]||[]
    const match=StudyProject.at(windows,t)
    if(match&&match.a<=t&&(match.b>t||t===rec.duration&&t===match.b))return match
    const near=match||ctx.all[rec.first]
    const next=ctx.gap
    if(next?.id===near.id)return next
    return ctx.gap={...near,gap:true,missing:true,labels:ctx.runs.map(()=>null)}
  }
  function advance(by){
    const entry=Compare.nextItem(state.timeline[state.ep],state.active.id,by)
    if(entry)jump(entry.id,null,true)
  }
  function pixels(items,rows,width,seconds){
    const size=Math.max(width,Math.min(8192,rows.length),1)
    const pixels=Array.from({length:size},()=>['transparent',0])
    for(let i=0;i<rows.length;i++){
      const a=Math.floor(rows[i].a*size/seconds)
      const b=Math.min(size,Math.max(a+1,Math.round(rows[i].b*size/seconds)))
      for(let j=a;j<b;j++)if(items[i][1]>=pixels[j][1])pixels[j]=items[i]
    }
    return pixels
  }
  function useAxis(ev){
    const l=layers[state.layer]
    l.coords??={x:'x',y:'y'}
    l.bounds??={x:l.x,y:l.y}
    const key=ev.target.id.slice(-1)
    const other=key==='x'?'y':'x'
    if(ev.target.value===l.coords[other])l.coords[other]=l.coords[key]
    l.coords[key]=ev.target.value
    project(l)
    update(true)
  }
  function project(l,layer=state.layer){
    const keys=['x','y']
    l.axes=keys.map(k=>l.measures[l.coords[k]])
    for(const key of keys){
      const metric=l.coords[key]
      if(!l.bounds[metric]){
        const values=Demo.table.rows.filter(r=>r.layer===layer).map(r=>metric==='length_s'?(r.b-r.a)/1e6:r.v[l.features.find(f=>f.key===metric)?.feature_id])
        l.bounds[metric]=StudyProject.extent(values)
      }
      l[key]=l.bounds[metric]
    }
  }
  function axes(){
    return Object.fromEntries(Object.entries(layers).map(([k,l])=>[k,{...l.coords||{x:'x',y:'y'}}]))
  }
  function restoreAxes(saved){
    for(const [k,l] of Object.entries(layers)){
      const coords=saved?.[k]
      l.bounds??={x:l.x,y:l.y}
      l.coords=coords&&coords.x!==coords.y&&['x','y'].every(v=>Object.hasOwn(l.measures,coords[v]))?{x:coords.x,y:coords.y}:{x:'x',y:'y'}
      project(l,k)
    }
  }
  function bind(){
    $('st-recording').onchange=e=>{
      const ep=e.target.value===''?null:+e.target.value
      state.recording=ep
      if(ep!=null)state.ep=ep
      state.scope=state.edgeScope=state.detailBase=null
      clearSelection()
      update(true)
      player.seek(state.ep,0)
    }
    for(const k of ['x','y'])$('axis-'+k).onchange=useAxis
  }
  return {prepare,actions,codes,reason,at,slot,index,description,advance,pixels,axes,restoreAxes,bind}
})()

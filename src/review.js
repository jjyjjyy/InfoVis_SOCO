const Review=(()=>{
  let clip=null
  const relevant=()=>state.view==='relationships'
  const edges=()=>state.selectedEdges||(state.selection?null:state.edgeScope)
  const cases=()=>state.linked?.cases||Array.from(edges()||[])
  const isTransition=()=>relevant()&&state.relation==='next'
  const label=side=>RelationView.lane(state,side)
  const size=()=>isTransition()?(state.linked?.cases.length??edges()?.size??0):0
  const enable=()=>size()>0
  function sync(){
    state.linked=Links.derive(state)
    const p=state.linked
    if(p){
      state.selection=p.selected
      state.clusterOrigin=null
      state.brushRun=null
      state.selectedEdges=isTransition()?new Set(p.cases):null
      state.source=`${label(p.from)} | ${isTransition()?RelationView.count(p.cases.length)+' transitions':Summary.relations[state.relation]}`
      state.pick=null
      if(!p.group)state.link.filter=null
    }else if(state.link&&(relevant()||!state.runs.includes(state.link.run)||state.link.topic!==Links.topic(state))){
      state.link=null
      if(state.selection)state.source=state.selectedEdges?RelationView.count(state.selectedEdges.size)+' transitions':'Selected times'
    }
    if(relevant()){
      el('report').innerHTML=RelationReport.render(state)
      el('legend').innerHTML=RelationView.tools(state)[0]
    }
    if(enable()){
      const ids=cases()
      const last=state.link?.id??state.reviewId
      const id=ids.includes(last)?last:ids.find(i=>state.all[i].ep===state.ep)??ids[0]
      prepare(id)
    }else close()
  }
  function close(){
    if(clip)player.pause()
    clip=null
    el('clip-review').hidden=true
    el('measurements').hidden=false
    el('play-preview').textContent=player.playing?'Pause':'Play'
  }
  function forget(){
    state.link=null
    state.linked=null
    state.selectedEdges=null
    close()
    if(relevant()){
      el('report').innerHTML=RelationReport.render(state)
      el('legend').innerHTML=RelationView.tools(state)[0]
    }
  }
  function prepare(id){
    const ids=cases(),pos=ids.indexOf(id)
    if(pos<0||!Links.isEdge(id))return
    state.reviewId=id
    if(state.link)state.link.id=id
    const {lo,hi,boundary,ep}=Links.range(id,state.radius)
    clip={id,ep,lo,hi,boundary,pos,ids}
    const start=ep*count
    const layered=LayerView.active()
    const tracks=layered?LayerView.current():state.runs.map(()=>state)
    const markers=tracks.map((ctx,i)=>{
      const side=layered?0:i
      const a=ctx.all[id].labels[side],b=ctx.all[Links.next(id)]?.labels[side]
      let bars=''
      if(Demo.common){
        let position=lo
        for(const row of localRows(ctx,ep)){
          if(row.missing||row.b<=lo||row.a>=hi)continue
          const code=row.labels[side]
          if(row.a>position)bars+=`<i style="flex:${row.a-position}"></i>`
          bars+=`<i style="flex:${Math.min(hi,row.b)-Math.max(lo,row.a)};background:${ctx.colors[code]}" title="${ctx.names[code]}"></i>`
          position=row.b
        }
        if(position<hi)bars+=`<i style="flex:${hi-position}"></i>`
      }else for(let t=Math.floor(lo/step);t<Math.ceil(hi/step);t++){
        const code=ctx.all[start+t].labels[side]
        bars+=`<i style="flex:${Math.min(hi,(t+1)*step)-Math.max(lo,t*step)};background:${ctx.colors[code]}" title="${ctx.names[code]}"></i>`
      }
      const prefix=layered?layers[ctx.layer].title:state.runs.length===2?label(side):''
      return `<div class="clip-track"><span><b>${prefix} </b>${ctx.names[a]??'-'} -> ${ctx.names[b]??'-'}</span><div>${bars}</div></div>`
    }).join('')
    const panel=el('clip-review')
    el('measurements').hidden=true
    panel.hidden=false
    panel.innerHTML=`<div class="clip-heading"><button data-step="-1" aria-label="Previous transition">&lt;</button>
      <strong>${RelationView.count(pos+1)} / ${RelationView.count(ids.length)}</strong>
      <button data-step="1" aria-label="Next transition">&gt;</button>
      <button data-boundary title="Go to transition">R${ep+1} | ${boundary} s</button><output id="clip-offset"></output></div>
      <div class="clip-lanes" style="--boundary:${100*(boundary-lo)/(hi-lo)}%">${markers}
      <input id="clip-scrub" type="range" min="${lo}" max="${hi}" step="0.01" aria-label="Time around transition"></div>`
    el('clip-scrub').oninput=e=>player.seek(ep,Math.min(+e.target.value,hi-1/Tracks.fps))
    tick(state.time)
  }
  function tick(time) {
    if(!clip)return
    const {ep,lo,hi,boundary}=clip
    const outside=state.ep!==ep||time<lo||time>=hi
    const offset=outside?'Outside':`${time>boundary?'+':''}${(time-boundary).toFixed(1)} s`
    const scrub=el('clip-scrub')
    scrub.value=outside?lo:time
    scrub.setAttribute('aria-valuetext',offset)
    el('clip-offset').textContent=offset
    scrub.parentElement.style.setProperty('--progress',outside?'-2%':`${100*(time-lo)/(hi-lo)}%`)
    el('play-preview').textContent=player.playing?'Pause':outside?'Play clip':time>=hi-1.1/Tracks.fps?'Replay':'Play clip'
  }
  function alignWindow(id){
    if(!clip||clip.id===id||Links.next(clip.id)===id)return
    const ids=cases()
    if(ids.includes(id))prepare(id)
    else {
      const prev=ids.find(i=>Links.next(i)===id)
      if(prev!=null)prepare(prev)
    }
  }
  function visit(id){
    if(!enable()||!cases().includes(id))return
    player.pause()
    prepare(id)
    state.ep=clip.ep
    player.seek(clip.ep,clip.lo)
    show(state.time,true)
  }
  function move(direction){
    if(!clip)return false
    const {ids,pos}=clip
    visit(ids[(pos+direction+ids.length)%ids.length])
    return true
  }
  function play(){
    if(!clip||player.playing)return player.toggle()
    const {lo,hi,ep}=clip
    if(ep!==state.ep||state.time<lo||state.time>=hi-1.1/Tracks.fps){
      state.ep=ep
      player.seek(ep,lo)
    }
    player.toggle(hi)
  }
  function reviewChoice(preferred) {
    player.pause()
    sync()
    if(!state.linked)return
    const ids=state.linked.cases
    const id=ids.includes(preferred)?preferred:ids.find(i=>state.all[i].ep===state.ep)??ids[0]
    if(isTransition())visit(id)
    else jump(id,null,true)
    el('report').scrollTop=0
  }
  function filter(key) {
    if(!state.linked)return
    state.link.filter=state.link.filter===key?null:key||null
    reviewChoice()
  }
  function inspect(id){
    if(enable()&&cases().includes(id))return visit(id)
    const key=Links.key(state.all[id].labels[0],state.all[Links.next(id)].labels[0])
    state.link=Links.pick(state,0,key,false)
    reviewChoice(id)
  }
  function panelTransitions(ids){
    player.pause()
    clearSelection()
    state.selection=Links.windows(ids)
    state.selectedEdges=new Set(ids)
    state.source=RelationView.count(ids.length)+' transitions'
    sync()
    const first=ids.find(i=>state.all[i].ep===state.ep)??ids[0]
    if(enable())visit(first)
    else jump(first)
  }
  function selectCell(side,key,add=false){
    if(RelationView.conditional(state,side)){
      if(state.linked.lookup.get(key)?.n)filter(key)
      return
    }
    const cell=Links.at(state.results[side],key)
    if(!cell?.items.length)return
    state.link=Links.pick(state,side,key,add)
    if(!state.link){clearSelection();show(state.time,true);return}
    reviewChoice()
  }
  function change(mode) {
    if(mode==='cross'&&!Compare.canCross)return
    if(mode==='method'&&state.runs.length===1){
      LayerMode.stop(state)
      Compare.setCompare(state,true)
    }
    if(state.relation!==mode&&state.link)clearSelection()
    state.relation=mode
    update()
  }
  function control(e){
    const {id,value}=e.target
    if(id==='similarity-metric')change(value)
    else if(id==='grid-size'){state.gridSize=+value;update()}
    else if(id==='cross-layer'||id==='cross-subject'){
      if(state.link)clearSelection()
      state.crossLayer=id==='cross-layer'?value:Compare.targetOf(state).target
      state.crossIndex=id==='cross-subject'?+value:state.crossLayer==='pair'?state.pairIndex:
        state.crossLayer==='individual'?state.mouse:0
      update()
    }else if(id==='clip-radius'){
      player.pause()
      state.radius=+value
      if(clip)visit(clip.id)
    }
  }
  function bind() {
    el('clip-review').addEventListener('click',e=>{
      const b=e.target.closest('button')
      if(!clip||!b)return
      if(b.dataset.step)move(+b.dataset.step)
      else if(b.hasAttribute('data-boundary')){
        state.ep=clip.ep
        player.seek(clip.ep,clip.boundary)
      }
    })
    el('query').addEventListener('click',e=>{
      const b=e.target.closest('[data-relation]')
      if(b)change(b.dataset.relation)
    })
    el('report').addEventListener('click',e=>{
      if(!relevant())return
      const b=e.target.closest('[data-link],[data-outcome]')
      if(!b)return
      if(b.dataset.outcome!=null)filter(b.dataset.outcome)
      else selectCell(+b.dataset.side,b.dataset.link,e.shiftKey)
    })
    document.addEventListener('keydown',e=>{
      if(!relevant()||!['Enter',' '].includes(e.key))return
      const cell=e.target.closest('rect[data-items][data-pick^="cell-"],path[data-link]')
      if(!cell)return
      const side=cell.dataset.link!=null?+cell.dataset.side:charts.indexOf(cell.closest('.chart'))
      if(side<0)return
      e.preventDefault()
      e.stopImmediatePropagation()
      if(LayerView.active()&&cell.dataset.link==null)LayerView.selectChart(side,[],false,cell.dataset.pick,e.shiftKey)
      else selectCell(side,cell.dataset.link??cell.dataset.pick.slice(5),e.shiftKey)
    },true)
  }
  return {bind,control,sync,forget,alignWindow,tick,play,move,selectCell,panelTransitions,visit,enable,inspect,size}
})()

const Session=(()=>{
  let key='soco.clip.demo.v1'
  const numeric=(n,min,max)=>Number.isFinite(n) && n>=min && n<=max
  const index=(n,max)=>Number.isInteger(n) && numeric(n,0,max)
  const list=(a,min,max,id)=>Array.isArray(a) && a.length>=min && a.length<=max && new Set(a).size===a.length && a.every(v=>index(v,id))
  const ids=a=>a===null || list(a,1,Demo.data.length,Demo.data.length-1)
  const period=a=>Array.isArray(a)&&a.length===2&&a.every(t=>Demo.common?numeric(t,0,Demo.duration):index(t,duration)&&t%step===0)
  const limit=v=>v===''||typeof v==='string'&&v.length<=24&&Number.isFinite(+v)&&/^[0-9.eE+-]+$/.test(v)
  const domain=d=>Array.isArray(d)&&d.length===2&&d[0]<d[1]&&d.every(v=>numeric(v,-1e6,1e6))

  function queryValid(layer,q){
    const n=layers[layer].names.length
    return !!q&&typeof q.metric==='string'&&Object.hasOwn(Summary.measures[layer],q.metric)&&limit(q.low)&&limit(q.high)&&
      ['mean','median','points','hist'].includes(q.chart)&&['asc','desc','count','state'].includes(q.sort)&&
      list(q.codes,1,n,n-1)&&list(q.contrast,Demo.common?1:Math.min(2,q.codes.length),2,n-1)&&q.contrast.every(i=>q.codes.includes(i))
  }
  function axesValid(s){
    const v=s?.viewRange
    if(s?.projection!=null&&!['measures','tsne'].includes(s.projection))return false
    if(s?.tsneRange!=null&&(!domain(s.tsneRange.x)||!domain(s.tsneRange.y)))return false
    return domain(s?.domains?.x)&&domain(s?.domains?.y)&&(!v||typeof v.key==='string'&&domain(v.domains?.y)&&
      (!v.key.startsWith('hist-')||domain(v.domains.x)))
  }
  function layersValid(s){
    if(s.layerMode==null)return Demo.common||pairs[s.pairIndex].includes(s.mouse)
    const {keys,settings}=s.layerMode
    return s.runs.length===1&&Array.isArray(keys)&&keys.length>=2&&keys.length===new Set(keys).size&&
      keys.includes(s.layer)&&keys.every(Compare.hasLayer)&&settings&&typeof settings==='object'&&!Array.isArray(settings)&&
      Object.entries(settings).every(([k,v])=>Compare.hasLayer(k)&&k!==s.layer&&axesValid(v)&&queryValid(k,v.query))
  }
  function valid(s){
    try{return !!compatible(s)}catch{return false}
  }
  function compatible(s) {
    const {query:q,condition:c}=s
    const n=layers[s.layer]?.names?.length
    return (s.dataset||'demo')===activeDataset && (!s.layout||Layout.valid(s.layout)) && s.version===1 && Compare.views.includes(s.view) && Object.keys(layers).includes(s.layer) &&
      index(s.mouse,Math.max(0,Demo.mice.length-1)) && index(s.pairIndex,Math.max(0,Demo.pairs.length-1)) &&
      (!Demo.common||index(s.groupIndex||0,Math.max(0,(layers.group?.entities.length||1)-1))&&
        (s.recording==null||index(s.recording,Demo.episodes-1))&&s.runs?.every(r=>layers[s.layer].methods.includes(r))) &&
      list(s.runs,1,2,methods.length-1) && index(s.alternate,methods.length-1) && (s.runs.length===2||!s.runs.includes(s.alternate)||Demo.common&&layers[s.layer].methods.length===1) &&
      index(s.ep,Demo.episodes-1) && numeric(s.time,0,Demo.common?Demo.recordings[s.ep].duration:duration) && Object.keys(Summary.relations).includes(s.relation) &&
      (s.brushRun==null || index(s.brushRun,methods.length-1) && !!s.selection) &&
      Links.valid(s) && ids(s.scope) && ids(s.selection) && (!s.scope||!s.selection||s.selection.every(i=>s.scope.includes(i))) &&
      list(s.hidden,0,n-1,n-1) && typeof s.differences==='boolean' && (!s.differences||s.runs.length===2) &&
      Samples.valid(s,ids)&&layersValid(s)&&axesValid(s)&&queryValid(s.layer,q)&&typeof s.note==='string'&&s.note.length<=500 &&
      c.kind==='phase'&&Clips.valid(c.metric)&&
      index(c.code,n-1)&&['paired','delta'].includes(c.chart)&&[c.a,c.b,c.period].every(period)
  }
  const fields=['groupIndex','recording','view','layer','layerMode','runs','alternate','brushRun','mouse','pairIndex','ep','time','query','condition','relation','link','crossLayer','crossIndex','gridSize','radius','reviewId','domains','projection','tsneRange','tsneCentral','differences','focusScale','detailBase','clusterOrigin','trail','byRecording']
  function capture(note) {
    const item={version:1,note,dataset:activeDataset,modules:SocoModules.snapshot(),layout:window.Dock?.layout(),viewRange:structuredClone(state.viewRange??null)}
    item.playback={mode:ClipVideo.mode,rate:el('rate').value}
    if(Demo.common)item.axes=StudySource.axes()
    for (const k of fields) item[k]=structuredClone(state[k])
    for (const k of ['selection','scope','hidden','edgeScope','selectedEdges']) item[k]=state[k]?[...state[k]]:null
    return item
  }
  function restore(item,{keepPlayback=false,reopening=false}={}) {
    if(keepPlayback)item={...item,ep:state.ep,time:state.time,reviewId:null,link:item.link?{...item.link,id:null}:null}
    for (const k of fields) state[k]=structuredClone(item[k])
    for (const k of ['selection','scope','hidden','edgeScope','selectedEdges']) state[k]=item[k]?new Set(item[k]):null
    state.projection??='measures'
    state.trail??=true
    state.byRecording??=false
    el('path').checked=state.trail
    if(!keepPlayback&&item.playback){
      ClipVideo.setMode(item.playback.mode)
      const rate=item.playback.rate
      if([...el('rate').options].some(o=>o.value===rate)){
        el('rate').value=rate
        player.rate(+rate)
      }
    }
    state.gridSize??=12
    state.radius??=3
    if(Demo.common)StudySource.restoreAxes(item.axes)
    state.source='Saved view'
    state.viewRange=structuredClone(item.viewRange??null)
    state.focusScale=item.focusScale===true
    replaceViewHash(item.view)
    el('notebook').close()
    if(item.layout)Dock.restore(item.view,item.layout)
    update()
    if(!keepPlayback&&!reopening)player.seek(state.ep,state.time)
  }
  let entries=[],parked=[]
  const status=text=>{el('storage').textContent=text}
  function render() {
    el('bookmarks').replaceChildren()
    el('export-session').disabled=!entries.length
    entries.forEach((item,i)=>{
      const row=document.createElement('article')
      const load=document.createElement('button')
      const label=LayerMode.active(item)?item.layerMode.keys.map(k=>layers[k].title).join(' + '):layers[item.layer].title
      load.textContent=`${Compare.titles[Compare.views.indexOf(item.view)]} | ${label} | R${item.ep+1} ${item.time.toFixed(1)} s`
      load.onclick=()=>restore(item)
      const remove=document.createElement('button')
      remove.textContent='Remove'
      remove.className='light'
      remove.onclick=()=>{entries.splice(i,1); persist()}
      const note=document.createElement('p')
      note.textContent=item.note
      row.append(load,remove,note)
      el('bookmarks').append(row)
    })
  }
  function persist() {
    document.dispatchEvent(new Event('session-change'))
    if(Demo.projectId){
      ProjectState.changed()
      status('Save the project to keep these views on other computers.')
      return render()
    }
    try {
      localStorage.setItem(key,JSON.stringify(entries))
      status('Saved in this browser.')
    } catch {
      status('Storage unavailable. Export JSON before closing.')
    }
    render()
  }
  function reset(source){
    key=Demo.common?'behaviall.views.'+(Demo.projectId?Demo.projectId+'.':'')+activeDataset:'soco.clip.demo.v1'
    entries=[]
    parked=[]
    status('')
    el('note').value=''
    el('bookmarks').replaceChildren()
    let legacy=false
    if(source==null)try{
      const data=JSON.parse(localStorage.getItem(key)||'[]')
      if(Array.isArray(data)&&data.every(valid)){
        source=data
        legacy=!!(Demo.projectId&&data.length)
      }
    }catch{status('Could not load saved views.')}
    for(const item of source||[])(valid(item)?entries:parked).push(item)
    if(parked.length)status(parked.length+' incompatible views kept in the project.')
    return legacy
  }
  reset()
  el('session').onclick=()=>{player.pause(); render(); el('notebook').showModal()}
  el('bookmark').onclick=()=>{
    const item=capture(el('note').value.trim())
    if (!valid(item)) return status('Check the selected settings before saving.')
    entries.unshift(item)
    el('note').value=''
    persist()
  }
  el('export-session').onclick=()=>{
    const anchor=document.createElement('a')
    anchor.href=URL.createObjectURL(new Blob([JSON.stringify(entries)],{type:'application/json'}))
    anchor.download='behaviall-views.json'
    anchor.click()
    setTimeout(()=>URL.revokeObjectURL(anchor.href),1000)
  }
  el('import-session').onchange=async e=>{
    const file=e.target.files[0]
    if (!file) return
    try {
      if (file.size>20e6) throw Error()
      const data=JSON.parse(await file.text())
      if (!Array.isArray(data)||!data.length||data.length>500||!data.every(valid)) throw Error()
      entries=data.concat(entries)
      persist()
    } catch { status('No views imported. Choose a valid behaviall session file.') }
    e.target.value=''
  }
  return {valid,capture,restore,reset,snapshot:()=>structuredClone(entries.concat(parked)),notes:()=>entries.filter(item=>item.note.trim())}
})()

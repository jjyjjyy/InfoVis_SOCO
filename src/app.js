const el=id=>document.getElementById(id)
let {duration,step,count,layers,methods,pairs}=Demo
const charts=[el('chart-a'),el('chart-b'),el('chart-c')]
const methodsUI=[el('first'),el('second'),el('third')]
let defaultLayer=Compare.hasLayer('group')?'group':Compare.layerKeys[0]
const initialQuery=(layer=defaultLayer)=>({metric:'x',low:'',high:'',chart:Demo.real?'mean':'points',sort:'state',codes:layers[layer].names.map((_,i)=>i),contrast:layers[layer].names.length>1?[0,1]:[0]})
const subjectName=i=>Demo.subjects?.[i]||'mice['+i+']'
let activeDataset=Demo.id
el('dataset').textContent=Demo.title+' - '+Demo.episodes+' clips'
document.body.classList.toggle('recorded',!!Demo.real)
const freshState=()=>({
  view:'clusters',projection:'measures',tsneRange:null,tsneCentral:false,layer:defaultLayer,layerMode:null,mouse:0,pairIndex:0,runs:[0],alternate:1,
  ep:0,time:Demo.common?0:10.5,relation:'next',query:defaultLayer?initialQuery():null,
  byRecording:false,gridSize:12,crossLayer:null,crossIndex:0,radius:3,edgeScope:null,selectedEdges:null,reviewId:null,link:null,linked:null,
  condition:{kind:'phase',metric:'y',code:0,chart:'paired',period:[0,duration],a:[0,duration/2],b:[duration/2,duration]},
  hidden:new Set(),selection:null,brushRun:null,scope:null,detailBase:null,clusterOrigin:null,points:[],differences:false,trail:true,recording:null,groupIndex:0
})
const state=freshState()
let plots=[],lastFrame=-1
const player=createPlayer(el('movie'),show,playing=>{
  el('toggle').setAttribute('aria-label',playing?'Pause':'Play')
  el('play-preview').textContent=playing?'Pause':Review.enable()?'Play clip':'Play'
  el('toggle').querySelector('use').setAttribute('href',playing?'#pause':'#play')
},ClipVideo)

function subjects() {
  const {layer,pairIndex,mouse}=state
  const choices=Demo.common?Demo.entityNames(layer):layer==='individual'? Demo.mice.map(subjectName) :
    layer==='pair'?pairs.map(pair=>pair.map(subjectName).join(' + ')):['All four mice']
  el('subject').innerHTML=Summary.options(choices,layer==='individual'?mouse:layer==='pair'?pairIndex:state.groupIndex)
  el('subject').parentElement.hidden=layer==='group'&&choices.length<2
  layerButtons(layer)
}

function layerButtons(layer) {
  for (const button of document.querySelectorAll('[data-layer]')) {
    const key=button.dataset.layer
    button.disabled=!Compare.hasLayer(key)
    button.title=button.disabled?'No '+button.textContent.trim().toLowerCase()+' cluster data in this dataset':''
    button.setAttribute('aria-pressed',key===layer)
  }
}

function methodsHeader() {
  const comparing = state.runs.length === 2
  el('model-context').hidden=!comparing||LayerView.active()
  if(LayerView.prepare())return
  el('swap-methods').hidden = !comparing
  methodsUI[1].hidden = charts[1].hidden = !comparing
  const save = el('save').querySelector('summary')
  save.title = comparing ? 'Save comparison' : 'Save chart'
  save.setAttribute('aria-label',save.title)
  const badge = s => comparing ? `<span class="letter ${s ? 'b' : ''}">${s?'B':'A'}</span>` : ''
  state.runs.forEach((run,s) => {
    const header = methodsUI[s]
    header.innerHTML=`${badge(s)}<strong class="run-title">${methods[run][0]}</strong><span class="state-tag"></span>`
    header.title=methods[run][1]
  })
  el('track-names').innerHTML = state.runs.map((run,s) =>
    `<span class="row-name">${badge(s)}<span>${methods[run][0]}</span></span>`).join('')
}



function setRange(ranges){
  if(LayerView.active())return LayerView.range(LayerView.index(),ranges)
  const plot=plots.find(Boolean)
  if(!plot)return
  Navigation.set(state,plot,ranges)
  if(el('point-scale'))el('point-scale').value=ranges?'custom':'all'
  draw()
}
const graphTools=Navigation.controls(el('plot-tools'),()=>plots[LayerView.index()],setRange)

let splitMarkup=''
function showSplit() {
  const panel=el('selection-split')
  const split=Compare.splitSelection(state)
  let markup=''
  if (split) {
    const visible=plots[split.to]?.visible||[]
    const shown=visible.reduce((n,p)=>n+Number(state.selection.has(p.id)),0)
    markup=Summary.splitPanel(state,split,split.total-shown)
  }
  el('finding').hidden=!!split||!!state.detailBase
  if (markup===splitMarkup) return
  splitMarkup=markup
  panel.innerHTML=markup
  panel.hidden=!split
}

el('selection-split').onclick=e=>{
  const button=e.target.closest('[data-cluster]')
  const split=Compare.splitSelection(state)
  if (!button||!split) return
  const rows=matched().filter(r=>r.labels[split.to]===+button.dataset.cluster)
  const next=Compare.nextItem(rows,state.active.id,1)
  if (next) jump(next.id,null,true)
}

function draw() {
  if(document.body.classList.contains('choose-data'))return
  if(state.view==='analysis'&&!state.results.length){plots=[];return}
  plots=LayerView.active()?LayerView.current().map((ctx,i)=>Charts.render(charts[i],ctx,0)):
    state.runs.map((_,i)=>Charts.render(charts[i],state,i))
  showSplit()
  graphTools.sync()
  if(el('visible-count'))el('visible-count').textContent=plots.map(p=>p?.visible?.length?.toLocaleString('en-US')).join(' / ')+' in view'
  for (const button of el('options').querySelectorAll('[data-choose]')) {
    button.disabled=!shown(+button.dataset.choose).length
  }
}

function shown(side) {
  if(LayerView.active())side=LayerView.index()
  if (state.view==='details'&&state.query.chart!=='points') return state.results[LayerView.active()?0:side].items.map(r=>r.id)
  return plots[side]?.visible.map(p=>p.id)??[]
}

function matched() {
  if (state.selection) return state.rows.filter(row=>state.selection.has(row.id))
  if (state.scope) return state.rows
  if (!state.differences||state.view!=='clusters') return []
  return state.rows.filter(row=>row.ep===state.ep && row.differs)
}

function denseTimeline(local) {
  const {runs,scope,view,selection,hidden,differences,ep}=state
  const filterSide=Compare.legendSide(state)
  const lanes=(LayerView.active()?LayerView.current():runs.map(()=>state)).map((ctx,i)=>{
    const rows=ctx===state?local:localRows(ctx,ep)
    const side=LayerView.active()?0:i
    return rows.map(row=>{
      const code=row.labels[side]
      const excluded=scope&&!scope.has(row.id)||view==='clusters'&&(hidden.has(row.labels[filterSide])||differences&&!row.differs)
      return [ctx.colors[code]||Charts.token('muted'),code==null?0:selection?.has(row.id)?1:(selection||excluded) ? .12 : .9]
    })
  })
  const laneCount=lanes.length
  if(runs.length>1&&differences&&view==='clusters')lanes.push(local.map(row=>[Charts.token('diff'),row.differs&&(!scope||scope.has(row.id))?1:0]))
  const track=el('ribbons')
  const width=selection?track.clientWidth:0
  track.replaceChildren(...lanes.map((items,i)=>{
    const pixels=Demo.common?StudySource.pixels(items,local,track.clientWidth,Demo.recordings[ep].duration):Timeline.pixels(items,width)
    const canvas=document.createElement('canvas')
    canvas.width=pixels.length
    canvas.height=1
    canvas.className=i<laneCount?'lane':'changes'
    const pen=canvas.getContext('2d')
    pixels.forEach(([color,alpha],x)=>{pen.fillStyle=color;pen.globalAlpha=alpha;pen.fillRect(x,0,1,1)})
    return canvas
  }))
}

function refreshWindow() {
  const {active,colors,names,selection,scope,ep,runs,view,layer}=state
  const comparing=runs.length===2
  el('interval').textContent=Demo.common?(active.gap?'No observation':active.a+'-'+active.b+' s'):`${active.i*step}-${(active.i+1)*step} s`
  el('measurements').innerHTML=Pose.measurements(active,layer,view==='details'?state.query.metric:null)
  el('episode').value=ep
  el('clip-name').textContent=Demo.recordings[ep].title
  if(LayerView.active())LayerView.live()
  else runs.forEach((_,i)=>{
    const code=active.labels[i]
    const tag=methodsUI[i].querySelector('.state-tag')
    tag.innerHTML=code==null?'No observation':(Review.enable()?'Now ':'')+Summary.dot(colors[code])+names[code]
    tag.title='State at playback time'
  })
  const local=localRows(state,ep)
  syncTimeline(local,selection)
  if (Demo.real||LayerView.active()) denseTimeline(local)
  else el('ribbons').innerHTML=runs.map((_,s)=>{
    const ribbon=local.map(row=>{
      const hidden=scope && !scope.has(row.id) || view==='clusters' &&
        (state.hidden.has(row.labels[Compare.legendSide(state)]) || state.differences && !row.differs)
      const css=selection?.has(row.id)?'match':hidden||selection?'faint':''
      return `<span class="${css}" style="--color:${colors[row.labels[s]]}"></span>`
    })
    return `<div class="lane" style="grid-template-columns:repeat(${count},1fr)">${ribbon.join('')}</div>`
  }).join('')
  if (comparing && !Demo.real && state.differences && view==='clusters') {
    const changes=local.map(row=>`<b style="background:${row.differs && (!scope||scope.has(row.id))?'var(--diff)':'transparent'}"></b>`)
    el('ribbons').insertAdjacentHTML('beforeend',`<div class="changes" style="grid-template-columns:repeat(${count},1fr)">${changes.join('')}</div>`)
  }
  const list=matched()
  const scoped=selection||scope
  const inspecting=!!state.detailBase
  const transitions=Review.size()
  document.querySelector('.matches').hidden=!scoped && !(comparing&&view==='clusters'&&state.differences)
  el('match-count').classList.toggle('selected',!!scoped)
  el('match-count').textContent=transitions?`${transitions} transitions`:scoped?`${list.length} ${selection?'selected':'in sample'}`:`${list.length} with different IDs`
  el('clear-match').hidden=!selection&&!inspecting
  for (const [id,dir] of [['prev-match','Previous'],['next-match','Next']]) {
    const button=el(id)
    button.title=dir+(transitions?' transition':scoped?' window in the list':' window with different cluster IDs')
    button.setAttribute('aria-label',button.title)
    button.disabled=!list.length
  }
  el('sample-size').textContent=Summary.sampleLabel(state)+
    (scope&&!scope.has(active.id)&&!Review.enable()?' | Viewing outside sample':'')
  el('all-windows').hidden=!scope||inspecting
  el('memo-selection').hidden=!selection
  el('reset-choice').hidden=!selection&&!inspecting
  el('view-hint').hidden=!!selection||!!inspecting
  el('reset-choice').title=inspecting&&state.detailBase.scope?'Clear selection and return to the shared sample (Esc)':'Clear selection (Esc)'
  el('sample-size').title=selection?state.source||'':''
  el('apply-sample').hidden=!selection&&!inspecting
  const lead=LayerView.active()?`<b>${layers[layer].title}</b>`:''
  el('finding').innerHTML=state.results.length&&!state.detailBase&&!(LayerView.active()&&view==='clusters')?lead+Summary.finding(state):''
  const pointText=Report.pointStats(state)
  el('point-stats').textContent=pointText
  el('point-stats').hidden=!pointText
  el('midpoint').hidden=false
  el('periods').innerHTML=''
  draw()
  window.Dock?.refresh()
  if(typeof SocoSDK!=='undefined')SocoSDK.notify()
}

function localRows(ctx,ep){
  if(!Demo.common)return ctx.all.slice(ep*count,(ep+1)*count)
  const rec=Demo.recordings[ep]
  return ctx.all.slice(rec.first,rec.first+rec.windows.length)
}

function prepareClock(){
  duration=Demo.common?Demo.recordings[state.ep].duration:Demo.duration
  el('seek').max=duration
  el('seek').step=Demo.common?'0.001':'0.1'
  el('midpoint').textContent=+(duration/2).toFixed(3)+' s'
  el('ticks').innerHTML=Array.from({length:11},(_,i)=>`<span style="left:${i*10}%">${+(i*duration/10).toFixed(3)} s</span>`).join('')
}
function changeSource(source,project){
  player.pause()
  if(state.link||state.selectedEdges)Review.forget()
  Demo=Tracks=source
  activeDataset=source.id
  ;({duration,step,count,layers,methods,pairs}=source)
  defaultLayer=Compare.hasLayer('group')?'group':Compare.layerKeys[0]
  Object.assign(state,freshState(),{viewRange:null,domains:null,pick:null,active:null,source:'',focusScale:false})
  if(Demo.common)state.runs=[layers[defaultLayer].methods[0]]
  plots=[]
  lastFrame=-1
  Summary.reset()
  SocoSDK.reset()
  const current=ProjectState.begin(project)
  ClipVideo.reset()
  el('rate').value='1'
  player.rate(1)
  el('dataset').textContent=source.title+' - '+source.episodes+' recording'+(source.episodes===1?'':'s')
  el('dataset').title=source.title
  el('episode').innerHTML=Summary.options(Demo.recordings.map((r,i)=>'R'+(i+1)+' - '+StudyUI.h(r.title)),0)
  el('path').checked=true
  prepareClock()
  replaceViewHash()
  document.body.classList.remove('choose-data')
  if(Session.valid(current))Session.restore(current,{reopening:true})
  else update(true)
  player.reload(state.ep,state.time)
  Dock.refresh(true)
  ProjectState.finish(project,current)
}

function show(time,force=false) {
  if(Demo.common&&duration!==Demo.recordings[state.ep].duration)prepareClock()
  state.time=Math.min(duration,Math.max(0,time))
  Review.tick(state.time)
  const frame=Tracks.frame(state.time)
  const row=Demo.common?StudySource.at(state,state.time):state.all[state.ep*count+Math.floor(frame/(Tracks.fps*step))]
  if (force||state.active!==row) {
    state.active=row
    refreshWindow()
  }
  if(Demo.common)window.BehaviorWorkbench?.tick()
  if(state.view==='analysis')window.SavedViews?.tick()
  el('clock').innerHTML=`<strong>${state.time.toFixed(1)} s</strong> / ${duration} s`
  el('seek').value=state.time
  el('seek').setAttribute('aria-valuetext',`${state.time.toFixed(1)} seconds`)
  el('cursor').style.setProperty('--time',`${state.time/duration*100}%`)
  if (!document.body.classList.contains('choose-data')&&(force||frame!==lastFrame)) {
    el('skeleton').innerHTML=SocoViews.get('review').draw(LayerView.active()?{...state,layer:'group'}:state,Pose)
    el('frame').textContent=Demo.common?'R'+(state.ep+1)+' | '+state.time.toFixed(2)+' s':Demo.real?`R${state.ep+1} | Clip frame ${frame}`:`R${state.ep+1} | Frame ${frame+1}`
    ClipVideo.preview()
    lastFrame=frame
  }
}

function update(reset=false,keepQuery=false,choice=null) {
  if(Demo.common)StudySource.prepare(state)
  const {layer,view}=state
  el('modules').hidden=el('analysis-tools').hidden=view!=='analysis'
  if(state.runs.length===1&&state.relation==='method')state.relation='next'
  document.body.classList.toggle('relationships',view==='relationships')
  document.body.classList.toggle('information',view==='details')
  if(LayerView.active()&&state.relation==='cross')LayerMode.cross(state)
  el('save-error').hidden=true
  const title=view==='clusters' && LayerView.active()?'Layer comparison':view==='clusters' && state.runs.length===2?'Cluster comparison':Compare.titles[Compare.views.indexOf(view)]
  document.title=`behaviall | ${title}`
  el('title').textContent=title
  el('scope').textContent=Demo.common?StudySource.description():`${Demo.episodes} recordings | ${duration/60} min each | ${step} s windows`
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash===`#${view}`) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
  if (reset || !state.domains) {
    state.viewRange=null
    state.tsneRange=null
    state.tsneCentral=false
    state.domains={x:layers[layer].x,y:layers[layer].y}
    state.hidden.clear()
    state.differences=false
    state.focusScale=false
  }
  state.pick=choice?.key??null
  state.points=choice?.points??[]
  if(state.clusterOrigin&&!state.runs.includes(state.clusterOrigin.run))state.hidden.clear()
  state.names=layers[layer].names
  state.colors=Charts.palette(layer+(Demo.real?'-recorded':''))
  state.all=Compare.pairRows(Demo.data,state)
  state.available=ObservationWindows.available(state)
  if(Demo.common){
    state.timeline=Demo.recordings.map(()=>[])
    for(const row of state.available)state.timeline[row.ep].push(row)
    state.gap=null
  }
  state.rows=state.scope?state.available.filter(r=>state.scope.has(r.id)):state.available
  state.scales=Stats.scale(state.detailBase?state.rows:state.available)
  const withChart=view!=='analysis'
  state.results=withChart?Analysis.calculate(state):[]
  subjects()
  methodsHeader()
  const stats=el('sample-stats')
  stats.hidden=view!=='details'
  stats.innerHTML=view==='details'?LayerView.current().map(Summary.sampleStats).join(''):''
  if (!keepQuery) {
    const query=el('query')
    query.hidden=view==='clusters'||!withChart
    query.innerHTML=withChart?Summary.query(state):''
  }
  const [legend,options]=withChart?Summary.tools(state):['','']
  el('view-hint').textContent=Summary.hint(state)
  el('legend').innerHTML=legend
  el('options').innerHTML=options
  if(Demo.common)StudySource.actions(state)
  Review.sync()
  if(view!=='relationships')el('report').innerHTML=withChart?Report.render(state):''
  show(state.time,true)
  if(Demo.projectId)ProjectState.changed()
}

function jump(id,mouse=null,start=false) {
  const row=state.all[id]
  if (!row) return
  if (mouse!=null && state.layer==='individual' && mouse!==state.mouse) {
    setMouse(mouse)
    update(true)
  }
  player.pause()
  state.ep=row.ep
  player.seek(row.ep,Demo.common?(start?row.a:(row.a+row.b)/2):(row.i+(start?0:.5))*step)
  show(state.time,true)
}

function dismissSelection(){
  if(Demo.projectId)ProjectState.changed()
  const recalculate=!!state.detailBase||state.view==='clusters'&&state.hidden.size>0
  Samples.release(state)
  clearSelection()
  if(recalculate){
    state.hidden.clear()
    update()
  }else{
    Review.sync()
    show(state.time,true)
  }
}

function selectDetail(ctx,ids,key,side,shift=false,brush=false){
  if(state.link||state.selectedEdges)Review.forget()
  if(!Samples.choose(state,ctx,side,ids,shift))return dismissSelection()
  state.hidden.clear()
  state.brushRun=brush&&!ctx.panel?ctx.runs[side]:null
  state.source=methods[ctx.runs[side]][0]+' | '+layers[ctx.layer].title
  const first=ids.find(id=>state.selection.has(id)&&state.all[id].ep===state.ep)??
    ids.find(id=>state.selection.has(id))??state.selection.values().next().value
  const points=!ctx.panel&&key?.startsWith('pt-')&&state.selection.size<=2?[...state.selection]:[]
  const pick=ctx.panel||shift?null:key
  update(false,false,{key:pick,points})
  jump(first)
}

function select(ids,key,side,source,brush=false,shift=false) {
  if(state.view==='details')return selectDetail(state,ids,key,side,shift,brush)
  if (!ids.length) {
    if (brush) {
      clearSelection()
      show(state.time,true)
    }
    return
  }
  if(state.link||state.selectedEdges)Review.forget()
  if(Demo.projectId)ProjectState.changed()
  state.brushRun=brush?state.runs[side]:null
  const first=ids.find(id=>state.all[id].ep===state.ep)??ids[0]
  state.points=[]
  state.selection=new Set(ids)
  Samples.mark(state,side)
  state.source=source||`${methods[state.runs[side]][0]} | ${Compare.titles[Compare.views.indexOf(state.view)]}`
  state.pick=key
  jump(first)
}

function clearSelection() {
  state.selection=null
  state.clusterOrigin=null
  Review.forget()
  state.brushRun=null
  state.source=''
  state.pick=null
  state.points=[]
}

function setMouse(id) {
  state.mouse=id
  if(Demo.common)return
  if (!pairs[state.pairIndex].includes(id)) state.pairIndex=pairs.findIndex(pair=>pair.includes(id))
}

function focusLayer(layer) {
  if (!Compare.hasLayer(layer)) return
  if(LayerView.active()){
    LayerMode.toggle(state,layer)
    return update()
  }
  LayerMode.stop(state)
  if (state.layer!==layer) {
    state.layer=layer
    state.query=initialQuery(layer)
    state.condition.code=Math.min(state.condition.code,layers[layer].names.length-1)
    if (layer!=='individual') state.condition.kind='phase'
  }
  update(true)
}

function replaceViewHash(view=''){
  if(location.hash.slice(1)===view)return
  try{history.replaceState(history.state,'',view?'#'+view:location.href.split('#')[0])}
  catch(error){
    if(error.name!=='SecurityError')throw error
    location.hash=view
  }
}

function navigate() {
  const hash=location.hash.slice(1)
  Samples.visit(state,Compare.views.includes(hash)?hash:'clusters')
  update()
}

el('episode').innerHTML=Summary.options(Demo.recordings.map((r,i)=>'R'+(i+1)+' - '+r.title),0)
document.addEventListener('pose-ready',e=>{if(e.detail===state.ep)show(state.time,true)})
el('seek').max=duration
el('ticks').innerHTML=Array.from({length:11},(_,i)=>`<span style="left:${i*10}%">${Math.round(i*duration/10)} s</span>`).join('')
el('toggle').onclick=Review.play
el('play-preview').onclick=Review.play
el('before').onclick=()=>Demo.common?StudySource.advance(-1):player.seek(state.ep,Math.max(0,state.active.i-1)*step)
el('after').onclick=()=>Demo.common?StudySource.advance(1):player.seek(state.ep,Math.min(count-1,state.active.i+1)*step)
el('midpoint').textContent=duration/2+' s'
el('midpoint').onclick=()=>player.seek(state.ep,duration/2)
el('periods').onclick=e=>{if(e.target.dataset.start!=null) player.seek(state.ep,+e.target.dataset.start)}
const syncTimeline=Timeline.bind(el('seek'),el('ribbons'),el('snap-guide'),step,(time,id)=>{
  if(id!=null)Review.alignWindow(id)
  if(player.playing||state.time!==time)player.seek(state.ep,time)
})
el('rate').onchange=e=>player.rate(+e.target.value)
el('episode').onchange=e=>{player.pause(); state.ep=+e.target.value; player.seek(state.ep,state.time); show(state.time,true)}
el('path').onchange=e=>{state.trail=e.target.checked; show(state.time,true)}
el('prev-match').onclick=()=>Review.move(-1)||jump(Compare.nextItem(matched(),state.active.id,-1)?.id)
el('next-match').onclick=()=>Review.move(1)||jump(Compare.nextItem(matched(),state.active.id,1)?.id)
el('clear-match').onclick=dismissSelection
el('reset-choice').onclick=dismissSelection
el('enlarge').onclick=()=>{
  const large=document.querySelector('.workspace').classList.toggle('large')
  el('enlarge').textContent=large?'Fit':'Enlarge'
  el('enlarge').setAttribute('aria-pressed',large)
}
el('apply-sample').onclick=()=>{
  if(!state.selection?.size&&!state.detailBase)return
  if(state.selection?.size)Samples.restrict(state)
  state.detailBase=null
  clearSelection()
  update(state.view!=='details')
  if (!Review.enable()&&state.rows.length&&!state.scope.has(state.active.id)) jump(state.rows[0].id)
}
el('all-windows').onclick=()=>{
  if(state.detailBase)return dismissSelection()
  state.scope=null
  state.edgeScope=null
  clearSelection()
  update(state.view!=='details')
}
el('inspect').onclick=()=>{player.pause(); Inspect.open(state,jump)}
LayerView.bind()
el('swap-methods').onclick=()=>{state.runs.reverse(); update()}
el('subject').onchange=e=>{
  LayerMode.stop(state)
  if(Demo.common){state[StudySource.slot(state.layer)]=+e.target.value}
  else if (state.layer==='pair') {
    state.pairIndex=+e.target.value
    setMouse(pairs[state.pairIndex][0])
  } else setMouse(+e.target.value)
  update(true)
}
for (const button of document.querySelectorAll('[data-layer]')) {
  button.onclick=()=>focusLayer(button.dataset.layer)
}

el('legend').onclick=e=>{
  const button=e.target.closest('[data-state]')
  if (!button) return
  const code=button.dataset.state
  const all=Analysis.detailCodes(state)
  if (state.view==='clusters') {
    const side=Compare.legendSide(state)
    const isolated=state.hidden.size===all.length-1&&!state.hidden.has(+code)
    if(code==='all'||(!e.shiftKey&&isolated))return dismissSelection()
    if(!e.shiftKey)state.hidden=new Set(all.filter(i=>i!==+code))
    else if(state.hidden.has(+code))state.hidden.delete(+code)
    else if(state.hidden.size<all.length-1)state.hidden.add(+code)
    if(!state.hidden.size){
      clearSelection()
      return update()
    }

    const ids=state.rows.filter(row=>!state.hidden.has(row.labels[side])&&
      (!state.differences||row.differs)).map(row=>row.id)
    if(!ids.length)return dismissSelection()
    Review.forget()
    state.selection=new Set(ids)
    Samples.mark(state,side)
    state.brushRun=state.runs[side]
    const labels=all.filter(i=>!state.hidden.has(i)).map(i=>state.names[i])
    state.source=methods[state.brushRun][0]+' | '+labels.join(', ')
    update()
    if(!e.shiftKey&&labels.length===1){
      const group=state.results[side].groups[+code]
      const candidates=group.filter(row=>state.selection.has(row.id))
      const row=Compare.representative(candidates.map(r=>ObservationWindows.side(r,side)),state.scales)
      if(row)jump(row.id,null,true)
    }
  } else {
    if(code==='all'){
      const q=state.query
      q.codes=state.names.map((_,i)=>i)
      q.contrast=q.codes.slice(0,2)
      if(state.detailBase||state.selection)return dismissSelection()
      return update()
    }
    const side=Math.max(0,Samples.sourceSide(state))
    const data=state.results[side]
    const group=(data.reference||data).groups.find(g=>g.code===+code)
    if(group?.n)selectDetail(state,Analysis.times(group.items),`group-${code}`,side,e.shiftKey)
  }
}

el('options').onclick=e=>{
  const projection=e.target.dataset.projection
  if(projection&&projection!==state.projection){
    state.projection=projection
    update(false,false,{key:state.pick,points:state.points})
    el('cluster-projection').querySelector('[aria-pressed=true]').focus({preventScroll:true})
    return
  }
  const button=e.target.closest('[data-choose]')
  if (button) select(shown(+button.dataset.choose),null,+button.dataset.choose)
}
el('options').onchange=e=>{
  if(e.target.id==='point-scale'){
    const central=e.target.value==='central'
    setRange(central?ClusterProjection.central(state):null)
    if(ClusterProjection.active(state))state.tsneCentral=central
    else state.focusScale=central
    e.target.value=central?'central':'all'
  }
  if (e.target.id==='different') {state.differences=e.target.checked; update()}
}
el('query').onclick=e=>{
  if (e.target.id==='reset-query') {state.query=initialQuery(state.layer); update()}
}
el('query').onchange=e=>{
  const {id,value}=e.target
  const q=state.query
  if (state.view==='relationships')return Review.control(e)
  if (id==='metric') {
    Object.assign(q,{metric:value,low:'',high:''})
    state.viewRange=null
  }
  else if (id==='chart'||id==='sort'||id==='low'||id==='high') q[id]=value
  update(false,id==='low'||id==='high')
}
el('report').onchange=e=>{
  const {id,value}=e.target
  if(id==='by-recording'){
    state.byRecording=e.target.checked
    el('report').innerHTML=Report.render(state)
    el('by-recording').focus({preventScroll:true})
    return
  }
  const contrast=state.query.contrast
  const k=id==='from'?0:1
  if (+value===contrast[1-k]) contrast.reverse()
  else contrast[k]=+value
  update()
}
el('report').onclick=e=>{
  const button=e.target.closest('button')
  if (!button) return
  if(button.dataset.measure&&state.view==='details'){
    el('metric').value=button.dataset.measure
    el('metric').dispatchEvent(new Event('change',{bubbles:true}))
    return
  }
  const {time,side,group}=button.dataset
  if (time!=null) jump(+time,null,true)
  if (group!=null) {
    const result=state.results[+side].groups.find(g=>g.code===+group)
    select(Analysis.times(result.items),`group-${group}`,+side,null,false,e.shiftKey)
  }
}

document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>el(b.dataset.close).close())
el('save').onclick=async e=>{
  const format=e.target.dataset.format
  if(!format)return
  el('save').open=false
  const notice=el('save-error')
  notice.hidden=true
  try {
    await saveCharts(state,format)
  } catch (error) {
    notice.textContent='Could not prepare the chart. '+error.message
    notice.hidden=false
  }
}
document.addEventListener('click',e=>{
  if (!el('save').contains(e.target)) el('save').open=false
})
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented||e.repeat||e.isComposing||!state.selection&&!state.detailBase)return
  if(e.target.closest('textarea,input,select,[contenteditable]')||!el('library').hidden)return
  if(document.querySelector('dialog[open],details[open] > .menu,.dock-menu:not([hidden]),[data-exit],.picking-memo,#memo-rail:not([hidden]),.dragging'))return
  e.preventDefault()
  dismissSelection()
})
document.addEventListener('keydown',e=>{
  if (!state.layer||!el('library').hidden||document.querySelector('dialog[open]') || e.target.closest('button,a,input,select,summary,textarea') || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.key===' ') Review.play()
  else if (e.key==='ArrowLeft') el('before').click()
  else if (e.key==='ArrowRight') el('after').click()
  else return
  e.preventDefault()
})
if(defaultLayer){
  window.addEventListener('hashchange',navigate)
  Review.bind()
  if(!document.body.classList.contains('choose-data')){
    navigate()
    player.seek(state.ep,state.time)
  }
  if(Demo.real)new ResizeObserver(()=>{
    if(state.selection)denseTimeline(localRows(state,state.ep))
  }).observe(el('ribbons'))
  const observer=new ResizeObserver(draw)
  charts.forEach((node,i)=>{
    observer.observe(node)
    const adjust=ranges=>LayerView.active()?LayerView.range(i,ranges):setRange(ranges)
    chartNavigation(node,()=>plots[i],adjust,(ids,multiple,key,shift)=>{
      if(LayerView.active())return LayerView.selectChart(i,ids,multiple,key,shift)
      if(state.view==='relationships'&&key?.startsWith('cell-'))Review.selectCell(i,key.slice(5),shift)
      else select(ids,key,i,null,multiple,shift)
    },graphTools)
  })
}else{
  layerButtons()
  el('title').textContent='No cluster data'
  el('scope').textContent='This dataset has no complete cluster assignments.'
  for(const node of document.querySelectorAll('main.page > :not(.toolbar), header nav, header .utilities button, .filters > :not(.layers)'))node.hidden=true
}

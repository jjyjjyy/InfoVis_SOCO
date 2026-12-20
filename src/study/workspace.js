window.BehaviorWorkbench=(()=>{
  const {id}=StudyUI
  const D=BehaviorData
  const view=id('study-view'),fields=id('study-fields')
  const controls=id('condition-tools'),board=document.querySelector('.workspace')
  const settings=()=>({seconds:30,target:'condition'})
  function exampleProject(){
    const data={opts:settings(),bus:new EventTarget(),title:Demo.title,analyses:[],questions:[]}
    try{
      data.analyses=window.BehaviallResults.map(AnalysisFiles.validate)
      data.questions=QuestionAnnotations.example(BehaviorQuestions.validate(window.BehaviallQuestions))
    }catch{
      data.warning='Example analyses are incomplete. You can still explore the clusters or open a project. Check data/clips/analyses.js in your copy of the site.'
    }
    return data
  }
  const original=exampleProject()
  const example=SocoSDK.store
  let file=null,cancel,last=[],active=null,lastWindow=null
  const runIds=()=>state.runs.map(i=>SocoSDK.store.metadata.runs[i].run_id)
  function demo(){
    const runs=runIds()
    const data=D.demo(SocoSDK.store,state.layer,state.layer==='individual'?state.mouse:state.layer==='pair'?state.pairIndex:0,runs,layers[state.layer].names,state.scope)
    for(const run of runs)data.names.set(D.key(state.layer,run),new Set(layers[state.layer].names))
    return {...original,data,rows:data.rows,layer:state.layer,runs,signal:cancel.signal,module:active,
      pick(list){if(list.length)select([...new Set(list.map(r=>r.win))],null,0,'Condition comparison')}}
  }
  function load(source){
    const next=source?StudyProject.create(source.data,source.title,source.link?example.metadata:null):Recording
    if(source){
      next.projectId=source.project?.projectId||source.projectId||ProjectMemos.id()
      source.projectId=next.projectId
    }
    if(source?.links){
      next.folder=true
      for(const rec of next.recordings)next.media.set(rec.ep,source.links.get(rec.recording_id))
    }
    if(source?.link){
      for(const rec of next.recordings){
        const ep=example.metadata.recordings.findIndex(r=>r.recording_id===rec.recording_id&&r.origin_us===rec.origin_us&&r.duration_us===rec.duration_us)
        if(ep<0)continue
        const byTime=new Map(example.windows.filter(w=>w.ep===ep).map(w=>[w.start_us,w]))
        const slot=(k,i)=>example.metadata.sets[k].findIndex((_,j)=>example.entity(ep,k,j)===next.store.entity(rec.ep,k,i))
        const position=(row,k,i)=>{
          const index=slot(k,i)
          const ref=byTime.get(row.start_us)
          return index<0||ref?.end_us!==row.end_us?null:example.position(ref.id,k,index)
        }
        next.media.set(rec.ep,{...next.media.get(rec.ep),example:ep,position,slot})
      }
    }
    ProjectState.leave()
    cancel?.abort()
    last=[]
    file=source?{...source,analysisContext:source.project?.analysis_context,questions:source.project?.questions||[],opts:settings(),bus:new EventTarget(),pick,selected:new Map(),
      get rec(){return next.recordings[state.ep]?.recording_id},
      get t(){return D.us(state.time)},
      focus(row){jump(row.win,null,true)}
    }:null
    StudyReview.cancel()
    changeSource(next,source?.project)
    if(id('study-dialog').open)id('study-dialog').close()
    document.dispatchEvent(new Event('dataset-opened'))
  }
  function pick(items){
    if(!items.length)return dismissSelection()
    const ids=[...new Set(items.map(r=>r.win))]
    select(ids,null,0,'Analysis')
    jump(ids[0],null,true)
  }
  function tracks(ctx){
    const {layer}=state
    const index=StudySource.index(state,layer)
    ctx.runs=runIds()
    ctx.layer=layer
    ctx.tracks=state.runs.map((n,i)=>{
      const run=ctx.runs[i]
      const rows=state.rows.map(r=>Demo.store.sample(Demo.data[r.id],layer,index)?.sources[n]).filter(Boolean)
      return {layer,run,rows,names:[...ctx.data.names.get(D.key(layer,run))]}
    })
    ctx.rows=ctx.tracks.flatMap(t=>t.rows)
  }
  function tick(){
    if(!file)return
    if(file.selection!==state.selection){
      file.selection=state.selection
      file.selected.clear()
      if(state.selection)for(const r of file.rows||[])if(state.selection.has(r.win))file.selected.set(r.id,r)
    }
    file.bus.dispatchEvent(new CustomEvent('time',{detail:state.time}))
  }
  function openQuick(api, ctx) {
    const work = file || demo()
    const replacePlan=plan=>{
      ctx.plan=plan
      ProjectState.changed(false)
      refresh(true)
      Dock.refresh(true)
    }
    api.renderQuick(view, {
      ...work,
      ui: StudyUI,
      table: BehaviorData,
      contrast: Contrast,
      controls,
      events: ctx.bus,
      clock: () => ({
        recording: SocoSDK.store.metadata.recordings[state.ep].recording_id,
        time: D.us(state.time)
      }),
      selectedRows: () => work.rows.filter(row => state.selection?.has(row.win)),
      replacePlan
    })
    ExperimentEditor.quick(controls,work,replacePlan)
  }
  function refresh(force=false){
    const ctx=file||original,analysis=state.view==='analysis'
    const stamp=[file,state.recording,state.groupIndex,state.rows,state.view,active,ctx.plan,state.layer,state.mouse,state.pairIndex,state.runs.join(','),state.scope]
    if(!force&&last.length&&stamp.every((v,i)=>last[i]===v))return
    last=stamp
    cancel?.abort()
    cancel=new AbortController()
    const installed = analysis && SocoModules.loadedModule(active)
    const quick = installed?.renderQuick || installed?.quick
    const saved=analysis&&SocoCatalog.some(m=>m.id===active&&m.result_type)
    document.body.classList.toggle('saved-analysis',saved)
    const api = file && installed
    const custom=!!(quick||api?.renderStudy)
    document.body.classList.toggle('study-comparing',custom)
    if(custom&&view.parentElement!==board)board.prepend(view)
    if(!custom&&view.parentElement===board)board.before(view)
    view.replaceChildren()
    view.hidden=!custom
    fields.hidden=!file
    controls.hidden=true
    controls.replaceChildren()
    ctx.module=active
    ctx.view=state.view
    ctx.signal=cancel.signal
    if(file){
      tracks(file)
      file.selection=undefined
      tick()
    }
    if (installed?.renderQuick) openQuick(installed, ctx)
    else if (installed?.quick) {
      view.textContent = 'Update Quick analysis in Manage modules > Installed to edit conditions.'
    } else if(api?.renderStudy){
      const host=document.createElement('div')
      view.append(host)
      const {signal}=ctx
      const cache=ctx.moduleSettings??=new Map()
      if(!cache.has(active))cache.set(active,new Map())
      const context={data:ctx.data,tracks:ctx.tracks,signal,settings:cache.get(active),selected:ctx.selected,events:ctx.bus,
        seek:r=>{if(!signal.aborted)ctx.focus(r)},select:rows=>{if(!signal.aborted)pick(rows)},
        clock:()=>({time:ctx.t,recording:ctx.rec})}
      Promise.resolve().then(()=>{if(!signal.aborted)return api.renderStudy(host,context)})
        .catch(e=>{if(!signal.aborted&&host.isConnected)host.textContent=e.message})
    }
  }
  function sync(module){
    active=module
    refresh()
    if(!file&&original.plan&&module&&state.active?.id!==lastWindow){
      lastWindow=state.active?.id
      original.bus.dispatchEvent(new Event('time'))
    }
  }
  id('study-data').onclick=()=>{player.pause();StudyImport.open(file,load,example)}
  StudySource.bind()
  document.addEventListener('DOMContentLoaded',()=>{
    if(document.body.classList.contains('choose-data'))StudyImport.open(null,load,example,true)
  },{once:true})
  function openCSV(text,title,options={}){
    const data=D.fromTable(D.csv(text),options)
    load({data,title,mapping:options,link:!!options.link})
  }
  return {sync,openCSV,tick,get file(){return file},get original(){return original}}
})()

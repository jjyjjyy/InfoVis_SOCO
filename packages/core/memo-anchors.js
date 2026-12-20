const MemoAnchors=(()=>{
  const tile=id=>document.querySelector('.tile[data-tile="'+id+'"]')
  const heading=id=>tile(id)?.querySelector('[data-tab][aria-pressed=true],.tile-head>strong')?.textContent||'Workspace'
  const keyAt=v=>Demo.common?StudyProject.at(Demo.recordings[v.ep].windows,v.time).time_key:SocoSDK.store.windows[v.ep*count+Math.floor(Tracks.frame(v.time)/(Tracks.fps*step))].time_key
  const task=(v,a)=>Layout.owner(v.layout?.extras?.[a?.panel]?.kind)||v.view
  const title=(v,a)=>Compare.titles[Compare.views.indexOf(task(v,a))]
  const target=v=>v.layer==='individual'?subjectName(v.mouse):v.layer==='pair'?pairs[v.pairIndex].map(subjectName).join(' + '):'Group'
  const stateName=(v,c)=>layers[v.layer].names[c]
  const validState=(v,c)=>Number.isInteger(c)&&c>=0&&c<layers[v.layer].names.length
  const isState=a=>a?.kind==='state'
  function describe(v,a){
    if(a?.kind==='analysis_result')return a.label
    if(isState(a))return layers[v.layer].title+' | '+stateName(v,a.code)
    return title(v,a)+' | '+target(v)
  }
  function context(v,a){
    if(a?.kind==='analysis_result')return 'Analysis / '+a.analysis_id
    const runs=a?.run==null?v.runs:[a.run]
    const model=runs.map(i=>methods[i][0]).join(' / ')
    if(isState(a))return model+' | '+title(v)
    const n=v.selection?.length||0
    return model+(n?' | '+n+' selected':'')
  }
  function textSelection(){
    const sel=window.getSelection()
    if(!sel?.rangeCount||sel.isCollapsed)return
    const range=sel.getRangeAt(0)
    const host=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement
    const panel=host?.closest('main .tile:not([data-tile="review"])')
    const quote=sel.toString().trim().slice(0,350)
    if(panel&&panel.contains(range.endContainer)&&quote)return {panel:panel.dataset.tile,quote,rect:range.getBoundingClientRect()}
  }
  function attach(kind,panel,label,extra={}){
    const view=Session.capture('')
    delete view.ep
    delete view.time
    delete view.reviewId
    if(view.link)delete view.link.id
    return {view,anchor:{version:2,kind,panel,label:label.slice(0,400),...extra}}
  }
  function chart(run){
    return attach('chart','main',title(state),run==null?{}:{run})
  }
  function stateAnchor(v,run,code){
    return {version:2,kind:'state',panel:'main',run,code,label:stateName(v,code)}
  }
  function cluster(run,code){
    const item=chart(run)
    item.anchor=stateAnchor(item.view,run,code)
    return item
  }
  function current(panel='main',excerpt,selection=false){
    if(excerpt)return attach('text',excerpt.panel,heading(excerpt.panel),{quote:excerpt.quote})
    if(panel&&panel!=='main'){
      const node=tile(panel)?.querySelector('.q-run-button[aria-pressed=true][data-result-anchor],.pr-detail[data-result-anchor],.exp-bar[aria-pressed=true],.pr-score[data-result-anchor],.saved-summary[data-result-anchor],.pr-title[data-result-anchor]')
      if(node)return resultMark(panel,node)
      return attach('panel',panel,heading(panel))
    }
    if(selection&&state.selection?.size){
      const run=state.link?.run??(state.runs.includes(state.brushRun)?state.brushRun:state.runs[0])
      const pick=state.pick&&!state.pick.startsWith('pt-')?state.pick:state.link?.codes?.length===1?'cell-'+state.link.codes[0]:null
      return attach('selection','main','Selected sample',{run,pick})
    }
    const codes=state.view==='clusters'?state.names.map((_,i)=>i).filter(i=>!state.hidden.has(i)):
      state.view==='details'?state.query.codes:[]
    return codes.length===1?cluster(state.runs[0],codes[0]):chart()
  }
  function targets({view:v,anchor:a}){
    if(a.panel!=='main'||a.kind==='text')return []
    const items=[]
    if(!isState(a)&&a.kind!=='chart')items.push({label:a.label,anchor:a})
    if(a.kind==='chart'&&a.run!=null)items.push({label:'Chart | '+methods[a.run][0],anchor:a})
    items.push({label:v.runs.length>1?'Whole comparison':'Whole chart',anchor:{version:2,kind:'chart',panel:'main',label:title(v)}})
    for(const [side,run] of v.runs.entries()){
      const model=(v.runs.length>1?(side?'B | ':'A | '):'')+methods[run][0]
      layers[v.layer].names.forEach((name,code)=>{
        items.push({label:name+' | '+model,anchor:stateAnchor(v,run,code)})
      })
    }
    return items
  }
  function resultMark(panel,node){
    const target=node.dataset.resultAnchor
    const fields=JSON.parse(target)
    const item=attach('analysis_result',panel,node.dataset.resultLabel||heading(panel),{...fields,target})
    const s=item.view.layout?.extras?.[panel]?.settings
    if(s&&(fields.study||fields.question_id)&&fields.run_id&&fields.aggregation){
      Object.assign(s,{method:fields.run_id,run:fields.run_id,measure:fields.measure,aggregation:fields.aggregation})
      if(fields.study)s.study=fields.study
      else s.experiment=fields.question_id
    }
    if(s&&fields.case_id){
      const id=PredictionData.key(fields)
      if(s.case!==id)s.range='input'
      s.case=id
      s.split=fields.split
    }
    if(s&&fields.condition_id&&node.dataset.side!=null){
      const target=+node.dataset.side
      if(s.interval?.side!==target)delete s.interval
      s.method=fields.run_id
      s.side=target
    }
    if(s&&fields.metric_id&&fields.analysis_id===s.analysis_id){
      s.metric=fields.metric_id
      s.split=fields.split
    }
    return item
  }
  const resultNode=a=>[...tile(a.panel)?.querySelectorAll('[data-result-anchor]')||[]].find(n=>n.dataset.resultAnchor===a.target||n.dataset.previousAnchor===a.target)
  function locate(e){
    const node=e.target
    const panel=node.closest('.tile')?.dataset.tile
    if(!panel||panel==='review')return
    const markNode=node.closest('[data-result-anchor]')
    if(markNode&&state.view==='analysis')return resultMark(panel,markNode)
    if(panel!=='main')return current(panel)
    const share=node.closest('#layer-shares [data-code]')
    if(share){
      LayerView.focus(share.closest('[data-shares]').dataset.shares)
      return cluster(state.runs[0],+share.dataset.code)
    }
    const legend=node.closest('#legend [data-state]')
    if(legend&&legend.dataset.state!=='all')return cluster(state.runs[0],+legend.dataset.state)
    const side=charts.indexOf(node.closest('.chart'))
    if(side<0)return current()
    const ctx=LayerView.active()?LayerView.current()[side]:state
    const run=ctx.runs[LayerView.active()?0:side]
    const mark=node.closest('[data-items],[data-pick]')
    const pick=mark?.dataset.pick
    if(pick&&!pick.startsWith('pt-')){
      const tip=mark.dataset.tip?.split('\n').slice(0,2).join(' | ')||'Chart mark'
      if(LayerView.active())LayerView.focus(ctx.layer)
      return attach('mark','main',tip,{pick,run})
    }
    const rect=charts[side].getBoundingClientRect()
    let nearest=mark?.dataset.items?Number(mark.dataset.items):null
    if(nearest==null){
      let dist=9**2
      for(const p of plots[side]?.visible||[]){
        const d=(e.clientX-rect.left-p.x)**2+(e.clientY-rect.top-p.y)**2
        if(d<dist){nearest=p.id;dist=d}
      }
    }
    const code=ctx.all[nearest]?.labels[LayerView.active()?0:side]
    if(LayerView.active())LayerView.focus(ctx.layer)
    return validState(state,code)?cluster(run,code):chart(run)
  }
  function open(row){
    const a=row.anchor
    if(a.kind==='analysis_result'){
      const p=QuestionAnnotations.project()
      const saved=row.view.layout?.extras?.[a.panel]
      const ids=[saved?.settings?.analysis_id,saved?.settings?.compare_id,a.analysis_id].filter(Boolean)
      const has=id=>a.study?p.questions.some(q=>q.id===id):a.question_id?ExperimentEditor.context().questions.some(q=>q.question_id===id):p.analyses.some(r=>r.analysis_id===id)
      if(!ids.every(has)||!SocoModules.installed().some(m=>m.id===saved?.kind))return 'Result unavailable. Restore the original report and dashboard to open this memo.'
    }
    const view=task(row.view,a)
    let snapshot=view===row.view.view?row.view:{...row.view,view,link:null,viewRange:null,relation:'next'}
    if(a.kind==='analysis_result'&&(a.study||a.annotation_ref)&&a.run_id){
      snapshot=structuredClone(snapshot)
      const s=snapshot.layout?.extras?.[a.panel]?.settings
      if(s){
        s.run=s.method=a.run_id
        if(a.study)s.study=a.study
        else s.experiment=a.question_id
      }
    }
    Session.restore(snapshot,{keepPlayback:true})
    const panel=['timeline','review'].includes(a.panel)?'main':a.panel
    const node=panel==='layers'?document.querySelector('.filters .layers'):tile(panel)
    if(!node||node.hidden)return
    if(a.kind==='analysis_result'){
      const mark=resultNode(a)
      if(!mark)return 'The original result or mark is unavailable.'
      for(let p=mark.parentElement;p&&p!==node;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true
      mark.scrollIntoView({block:'center'})
      mark.animate([{outline:'3px solid var(--memo)'},{outline:'3px solid transparent'}],{duration:1800})
      if(a.clip_id)queueMicrotask(()=>mark.dispatchEvent(new MouseEvent('click',{bubbles:true})))
      return
    }
    const r=node.getBoundingClientRect()
    const top=document.querySelector('.toolbar').offsetHeight+8
    if(r.top<top||r.top>innerHeight-document.querySelector('.timeline').offsetHeight-85)
      window.scrollBy(0,r.top-top)
    node.animate([{outline:'3px solid var(--memo)'},{outline:'3px solid transparent'}],{duration:1400})
    if(a.quote){
      const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
      let text
      while((text=walker.nextNode())){
        const start=text.data.indexOf(a.quote)
        if(start<0)continue
        const range=document.createRange()
        range.setStart(text,start)
        range.setEnd(text,start+a.quote.length)
        if(window.Highlight&&CSS.highlights){
          const mark=new Highlight(range)
          CSS.highlights.set('memo-quote',mark)
          setTimeout(()=>{if(CSS.highlights.get('memo-quote')===mark)CSS.highlights.delete('memo-quote')},4000)
        }
        break
      }
    }
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  function matches({view:v,anchor:a}){
    if(a.kind==='analysis_result')return state.view==='analysis'&&!tile(a.panel)?.hidden&&!!resultNode(a)
    if(a.run!=null&&!state.runs.includes(a.run))return false
    if(isState(a)&&LayerView.active())return state.layerMode.keys.includes(v.layer)&&
      (['clusters','details'].includes(state.view)||state.view===v.view)
    if(v.layer!==state.layer)return false
    if(!isState(a)&&LayerMode.active(v)!==LayerView.active())return false
    if(!isState(a)&&LayerView.active()&&(!same(v.layerMode.keys,state.layerMode.keys)||v.mouse!==state.mouse||v.pairIndex!==state.pairIndex))return false
    if(isState(a))return ['clusters','details'].includes(state.view)||state.view===v.view
    if(task(v,a)!==state.view||target(v)!==target(state))return false
    if(a.run==null&&!same(v.runs,state.runs))return false
    if(v.view==='analysis'&&(tile(a.panel)?.hidden!==false||!same(v.scope,state.scope?[...state.scope]:null)))return false
    if(a.panel!=='main'&&a.panel!=='report'){
      const now=Dock.layout().extras?.[a.panel]
      return !!now&&same(v.layout?.extras?.[a.panel],now)
    }
    if(!same(v.scope,state.scope?[...state.scope]:null))return false
    if(v.view==='analysis')return same(v.condition,state.condition)
    if(v.view==='relationships')return Links.topic(v)===Links.topic(state)&&v.gridSize===state.gridSize&&
      (v.relation!=='method'||same(v.runs,state.runs))&&same(v.link?.codes,state.link?.codes)
    if(v.view==='details')return same({...v.query,sort:null},{...state.query,sort:null})
    return true
  }
  function center(points,accept){
    let x=0,y=0,n=0
    for(const p of points)if(accept(p)){x+=p.x;y+=p.y;n++}
    if(!n)return
    return {x:x/n,y:y/n}
  }
  function position(row,side){
    const {anchor:a,view:v}=row
    const ctx=LayerView.active()?LayerView.current()[side]:state
    const runSide=LayerView.active()?0:side
    if(a.panel!=='main'||v.layer!==ctx?.layer||(a.run==null?runSide!==0:a.run!==ctx.runs[runSide]))return
    const chart=charts[side],points=plots[side]?.visible||[]
    const corner={x:chart.clientWidth-48,y:24}
    let mark
    if(isState(a)){
      if(state.view==='clusters'||state.view==='details'&&state.query.chart==='points')
        return center(points,p=>ctx.all[p.id].labels[runSide]===a.code)
      if(state.view!=='details')return corner
      const marks=chart.querySelectorAll('[data-pick="group-'+a.code+'"],[data-pick^="bin-'+a.code+'-"]')
      for(const item of marks)if(!mark||item.getBoundingClientRect().height>mark.getBoundingClientRect().height)mark=item
      if(!mark)return
    }else if(a.point!=null)return points.find(p=>p.id===a.point)
    else if(a.pick)mark=chart.querySelector('[data-pick="'+a.pick+'"]')
    else if(a.kind==='selection'&&v.selection?.length&&points.length){
      const ids=new Set(v.selection)
      return center(points,p=>ids.has(p.id))
    }
    if(!mark)return corner
    const r=mark.getBoundingClientRect(),box=chart.getBoundingClientRect()
    if(r.bottom<box.top||r.top>box.bottom||r.right<box.left||r.left>box.right)return
    return {x:r.left-box.left+r.width/2,y:Math.max(12,r.top-box.top)}
  }
  return {keyAt,validState,describe,context,current,locate,targets,matches,position,open,textSelection}
})()
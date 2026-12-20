const AnalysisOverview=(()=>{
  const filters=new WeakMap()
  const nameOf=m=>SocoModules.title(m.id)
  function render(host,catalog,installed){
    const project=window.BehaviorWorkbench?.file||window.BehaviorWorkbench?.original
    if(!project)return
    const {h,picker}=StudyUI
    const entries=project.analyses||[]
    const byType=new Map(catalog.filter(m=>m.result_type).map(m=>[m.result_type,m]))
    if(byType.has('classification'))byType.set('prediction',byType.get('classification'))
    const model=r=>r.run_id||r.predictor?.name||''
    const issueFor=(a,b)=>a.type==='prediction'&&b.type==='prediction'?'':ResultMatch.reason(a,b)
    const label=r=>nameOf(byType.get(r.type))
    const rows=entries.filter(r=>byType.has(r.type))
    const positions=new Map(rows.map((r,i)=>[r,i]))
    const title=r=>r.model&&r.title.endsWith(' | '+r.model)?r.title.slice(0,-r.model.length-3):r.title
    const query=filters.get(project)||{search:'',model:'',type:'',layer:'',selected:[]}
    filters.set(project,query)
    query.selected=query.selected.filter(r=>rows.includes(r))
    const options=(key,title,format,field=key)=>picker('find-'+key,title,[['','All'],...new Map(rows.map(r=>[key==='model'?model(r):r[field]||'none',format(r)]))],query[key])
    const count=(n,title)=>n+' '+title+(n===1?'':'s')
    const status=m=>{
      const needs=ModulePreview.readiness(m)
      if(needs!=='Ready to use')return needs
      if(m.result_type==='comparison')return count(QuestionAnnotations.questions().length+ExperimentEditor.context().questions.length,'question')+' / '+count(rows.filter(r=>r.type==='comparison').length,'report')
      if(m.result_type)return count(rows.filter(r=>byType.get(r.type)===m).length,'result')
      return 'Local calculation'
    }
    const action=m=>installed.has(m.id)?'Open':SocoModules.records.has(m.id)?'Manage':'View module'
    const browse=m=>installed.has(m.id)?'data-open-analysis':'data-browse'
    host.innerHTML=`<div class="q-home"></div>
      <div class="overview-head"><div><h2>Saved reports</h2><p>${count(rows.length,'result')} across ${count(new Set(rows.map(model)).size,'model')}</p></div>
      <button class="light" data-import>Import results</button></div>
      <div class="overview-query" ${rows.length?'':'hidden'}>
        <label>Search<input type="search" placeholder="Question, model or ID" value="${h(query.search)}"></label>
        ${options('model','Model',r=>r.model||model(r),'run_id')}
        ${options('type','Report type',r=>r.type==='classification'?'Classification (v1)':r.type==='prediction'?'Prediction (v2)':label(r))}${options('layer','Layer',r=>r.layer||'No layer')}
      </div>
      <div class="overview-selection" ${rows.length?'':'hidden'}><span aria-live="polite"></span><button class="light" data-clear-pair>Clear</button>
        <button class="action" data-open-pair>Compare selected</button></div>
      <div class="result-index"></div>
      <div class="overview-head"><h2>Dashboards</h2><button class="light" data-add>+ Add analysis</button></div>
      <div class="overview-modules">${catalog.map(m=>`<button ${browse(m)}="${h(m.id)}"><strong>${h(nameOf(m))}</strong>
        <small>${h(status(m))}</small><span>${action(m)}</span></button>`).join('')}</div>`
    const one=s=>host.querySelector(s)
    const compare=byType.get('comparison')
    if(compare)QuestionView.overview(one('.q-home'),q=>{
      const settings=q.question_id?{experiment:q.question_id}:{study:q.id}
      if(installed.has(compare.id))Dock.openModule(compare.id,settings)
      else SocoLibrary.open(compare.id,settings)
    },installed.has(compare.id))
    const grid=one('.result-index')
    const pair=one('[data-open-pair]'),clear=one('[data-clear-pair]')
    function open(r,b){
      const m=byType.get(r.type)
      const settings={analysis_id:r.analysis_id,...(b?{compare_id:b.analysis_id}:{})}
      if(installed.has(m.id))Dock.openModule(m.id,settings)
      else SocoLibrary.open(m.id,settings)
    }
    function draw(){
      const found=rows.filter(r=>(!query.type||r.type===query.type)&&(!query.layer||(r.layer||'none')===query.layer)&&
        (!query.model||query.model===model(r))&&
        [r.title,r.analysis_id,r.question_id,r.task?.target,r.predictor?.name,r.model,r.run_id].join(' ').toLowerCase().includes(query.search.trim().toLowerCase()))
      const [a,b]=query.selected
      if(a)found.sort((i,j)=>{
        const rank=r=>query.selected.includes(r)?0:issueFor(a,r)?2:1
        return rank(i)-rank(j)
      })
      const issue=b&&a.type!=='prediction'?ResultMatch.match(a,b).error:''
      pair.disabled=!b||!!issue
      clear.hidden=!a
      one('.overview-selection span').textContent=a?
        query.selected.map(r=>r.title).join(' vs ')+(issue?' / '+issue:''):
        count(found.length,'result')
      if(!found.length){
        grid.innerHTML=rows.length?'<p>No results match these filters.</p>':'<p>No saved results</p>'
        return
      }
      grid.innerHTML=`<table><thead><tr><th>Pick</th><th>Analysis</th><th>Model</th><th>Layer</th><th>Result</th><th></th></tr></thead><tbody>${found.map(r=>{
        const checked=query.selected.includes(r)
        const m=byType.get(r.type)
        const summary=r.type==='prediction'?count(r.metrics?.length||0,'score')+' / '+count(r.cases?.length||0,'case'):r.type==='classification'?count(r.clips.filter(c=>c.split==='test').length,'test clip'):
          r.type==='comparison'?count(r.effects.length,'measure'):r.rows?count(r.rows.length,'row'):count(r.clips?.length||0,'clip')
        const i=positions.get(r)
        const reason=a&&!checked?issueFor(a,r):''
        const disabled=!['classification','prediction','comparison'].includes(r.type)||!!(b&&!checked)||!!reason
        return `<tr class="${checked?'picked':''}"><td><input type="checkbox" data-pick-result="${i}" title="${h(reason||r.title)}" aria-label="Compare ${h(r.title)}" ${checked?'checked':''} ${disabled?'disabled':''}></td>
          <td><button data-view-result="${i}" title="${h(r.title)}">${h(title(r))}</button><small>${h(r.type==='prediction'?r.analysis_id:label(r))}</small></td>
          <td title="${h(r.run_id)}">${h(r.predictor?.name||ResultMatch.model(r))}</td><td>${h(r.layer||'-')}</td><td>${h(summary)}</td>
          <td><button data-view-result="${i}">${action(m)}</button></td></tr>`
      }).join('')}</tbody></table>`
    }
    one('input[type=search]').oninput=e=>{query.search=e.target.value;draw()}
    for(const key of ['model','type','layer'])one('#find-'+key).onchange=e=>{query[key]=e.target.value;draw()}
    grid.onchange=e=>{
      const idx=e.target.dataset.pickResult
      if(idx==null)return
      const r=rows[+idx]
      query.selected=e.target.checked?[...query.selected,r]:query.selected.filter(x=>x!==r)
      draw()
      grid.querySelector('[data-pick-result="'+idx+'"]')?.focus({preventScroll:true})
      if(query.selected.length===1)grid.scrollTop=0
    }
    grid.onclick=e=>{
      const id=e.target.closest('button')?.dataset.viewResult
      if(id!=null)open(rows[+id])
    }
    pair.onclick=()=>open(...query.selected)
    clear.onclick=()=>{query.selected=[];draw()}
    one('[data-import]').onclick=()=>{
      el('study-data').click()
      document.querySelector('#study-dialog [data-do=manage]')?.click()
    }
    one('[data-add]').onclick=()=>SocoLibrary.open()
    one('.overview-modules').onclick=e=>{
      const d=e.target.closest('button')?.dataset
      if(d?.browse)SocoLibrary.open(d.browse)
      if(d?.openAnalysis)Dock.openModule(d.openAnalysis)
    }
    draw()
  }
  return {render}
})()

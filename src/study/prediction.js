const PredictionView=(()=>{
  const {h,fmt,picker,download,csv}=StudyUI
  const P=PredictionData,C=PredictionCharts
  const value=x=>x===undefined?'Missing':typeof x==='string'?x:JSON.stringify(x)
  const number=x=>Number.isFinite(x)?String(+x.toPrecision(7)):'-'
  const deltaUnit=metric=>metric.unit==='%'?'pp':metric.unit
  const label=(r,x)=>r.task.kind==='classification'?r.task.classes.find(c=>c.id===x)?.name||value(x):value(x)
  const probabilities=(r,c)=>c.probabilities?r.task.classes.map(k=>k.name+' '+fmt(c.probabilities[k.id]*100)+'%').join(' / '):''
  const conditionSet=r=>r.condition_ref&&AnalysisContext.resolve(ExperimentEditor.context().condition_sets,r.condition_ref)?.conditions||r.conditions
  const conditionName=(r,id)=>conditionSet(r)?.find?.(v=>v?.id===id)?.name||id
  const title=c=>[c.case_id,c.fold==null?'':'fold '+c.fold,c.repeat==null?'':'repeat '+c.repeat].filter(Boolean).join(' / ')
  const mark=(r,fields,name)=>`data-result-anchor="${h(JSON.stringify({analysis_id:r.analysis_id,...fields}))}" data-result-label="${h(name)}"`
  const caseMark=(r,c)=>mark(r,{case_id:c.case_id,split:c.split,fold:c.fold,repeat:c.repeat},r.title+' / '+title(c))
  const metricMark=(r,m)=>mark(r,{metric_id:m.id,split:m.split},r.title+' / '+m.name+' / '+m.split)
  const testMetrics=r=>(r.metrics||[]).filter(m=>m.split==='test')
  function method(r){
    const context=ExperimentEditor.context()
    const refs=[['Conditions',r.condition_ref,context.condition_sets],['Behavior',r.annotation_ref,context.annotations]].filter(([,v])=>v)
    const description=([label,ref,items])=>{
      const item=AnalysisContext.resolve(items,ref)
      const subtitle=item?.conditions?.map(c=>c.name).join(' / ')||item?.criterion||''
      return '<span title="'+h(subtitle)+'">'+label+' / '+h(item?.name||ref.id)+' v'+ref.revision+(item?'':' (definition unavailable)')+'</span>'
    }
    const conditions=conditionSet(r)
    const split=[r.validation?.method,r.validation?.split_unit,r.validation?.split_id].filter(Boolean)
    return `<div class="study-flow">
      ${r.predictor?.name?'<b>'+h(r.predictor.name)+' '+h(r.predictor.version)+'</b>':''}
      ${r.run_id?'<span>Cluster input / '+h(r.run_id)+' / '+h(r.layer)+'</span>':''}
      ${split.length?'<span>'+h(split.join(' / '))+'</span>':''}
      ${refs.map(description).join('')}</div>
      ${ResultDetails.render(r,conditions)}`
  }
  function score(r,m){
    const b=m.baseline,i=m.interval
    return `<section class="pr-score" ${metricMark(r,m)}><strong>${h(m.name)} / ${m.split}</strong>
      <div><b>${h(m.value==null?m.reason:number(m.value))}</b> ${h(m.unit)}</div>
      <small>${m.n??'Unknown n'} ${h(m.sample_unit)}${m.better==='none'?'':' / '+m.better+' is better'}</small>
      ${b?'<span>'+h(b.name)+' / '+number(b.value)+(m.value==null?'':' / change '+number(m.value-b.value)+' '+h(deltaUnit(m)))+'</span>':''}
      ${i?'<span>'+number(i.level*100)+'% '+h(i.method)+' / '+number(i.low)+' to '+number(i.high)+'</span>':''}</section>`
  }
  function comparison(a,b,metric,info,series,field){
    const {other,diffs,issues,paired,left,right}=info
    const difference=diffs.map(d=>`<tr><th>${h(d.path)}</th><td>${h(value(d.x))} ${h(d.unit)}</td><td>${h(value(d.y))} ${h(d.otherUnit)}</td></tr>`).join('')
    const scores=(r,m)=>m?score(r,m):testMetrics(r).map(v=>score(r,v)).join('')||'<p>No saved test score.</p>'
    return `<section class="pr-compare">
      <div class="study-flow">${testMetrics(a).length?picker('pr-metric','Test score',testMetrics(a).map(m=>[m.id,m.name]),metric.id):''}
        <b>${paired.size} matched targets</b><span>Excluded / ${left-paired.size} left, ${right-paired.size} right</span></div>
      <table><thead><tr><th>Changed setting</th><th>${h(a.analysis_id)}</th><th>${h(b.analysis_id)}</th></tr></thead><tbody>${difference||'<tr><td colspan="3">Identical settings</td></tr>'}</tbody></table>
      <div class="pr-scores"><div>${scores(a,metric)}</div><div>${scores(b,other)}</div></div>
      ${issues.length?'<p class="pr-warn">Separate reports only. '+h(issues.join(' '))+'</p>':
        '<p>Right minus left / <b>'+number(other.value-metric.value)+' '+h(deltaUnit(metric))+'</b>. Same test targets.</p>'}
      ${series.length?C.series(series,field,metric):''}
      <details><summary>Second run / ${h(b.title)}</summary>${b.task.target?'<p>'+h(b.task.target)+'</p>':''}${method(b)}
      ${(b.metrics||[]).filter(m=>m!==other).map(m=>score(b,m)).join('')}</details></section>`
  }
  function track(r,c){
    if(!c.recording_id)return
    const meta=SocoSDK.store.metadata
    const ep=meta.recordings.findIndex(x=>x.recording_id===c.recording_id)
    if(ep<0)return
    const rec=meta.recordings[ep]
    const select=r.run_id?[r.run_id]:meta.runs.map(v=>v.run_id)
    for(const layer of r.layer?[r.layer]:Object.keys(meta.sets)){
      for(const [index] of meta.sets[layer].entries()){
        if(c.entity_id&&SocoSDK.store.entity(ep,layer,index)!==c.entity_id)continue
        const run_id=select.find(id=>meta.runs.some((v,i)=>v.run_id===id&&(!Demo.common||Demo.recordings[ep].slots[layer][index].has(i))))
        if(run_id){
          const media=Demo.media?.get(ep)
          const playable=!Demo.common||media?.example!=null||media?.video&&!media.videoIssue||media?.poseFile&&!media.poseIssue
          return {run_id,layer,title:r.title,duration:rec.duration_us/1e6,playable}
        }
      }
    }
  }
  function detail(r,c,peer){
    if(!c)return ''
    const target=track(r,c)
    const range=(v,k)=>v&&target&&v[1]<=target.duration?`<button class="light" data-range="${k}">${target.playable?'Play':'Locate'} ${k}</button>`:''
    const input=range(c.input_range_s,'input')
    const goal=P.equal(c.input_range_s,c.target_range_s)?'':range(c.target_range_s,'target')
    const warn=P.timing(r,c)
    return `<section class="pr-detail" ${caseMark(r,c)}><div class="study-flow"><b>${h(title(c))}</b>
      <span>${h([StudyUI.recordingName(c.recording_id),StudyUI.subject(c.recording_id,r.layer,c.entity_id),conditionName(r,c.condition_id)].filter(Boolean).join(' / '))}</span>${input}${goal}</div>
      ${C.ranges(c)}${!input&&!goal?'<small>No linked time range for replay.</small>':!target.playable?'<small>Timeline only. Add video or pose data for playback.</small>':''}
      ${warn.length?'<p class="pr-warn">Check timing against '+h(warn.join(', '))+'.</p>':''}
      <p>Observed ${h(c.observed==null?'-':label(r,c.observed))} / Predicted ${h(label(r,c.predicted))} ${h(r.task.unit)}
      ${c.probabilities?' / '+h(probabilities(r,c)):''}</p>
      ${peer?'<p>Second run / Predicted '+h(label(r,peer.predicted))+' / '+h(probabilities(r,peer))+'</p>'+(P.equal(c.input_range_s,peer.input_range_s)?'':C.ranges(peer)):''}</section>`
  }
  function render(host,a,b,peers,s,linked){
    const one=selector=>host.querySelector(selector)
    const splits=['test','validation','train'].filter(k=>[...a.metrics||[],...a.cases||[]].some(c=>c.split===k))
    if(!splits.includes(s.split))s.split=splits[0]
    const cls=a.task.kind==='classification',reg=a.task.kind==='regression'
    const cases=a.cases||[],indices=new Map(cases.map((v,i)=>[v,i]))
    let rows,current,series=[],info,filtered,offset=0
    function draw(){
      const metric=testMetrics(a).find(m=>m.id===s.metric)||testMetrics(a)[0]
      s.metric=metric?.id
      info=b&&P.compare(a,b,metric)
      const field=info?.ok&&P.settings(a).find(f=>f.id===info.diffs[0].id&&Number.isFinite(f.value))
      series=[]
      if(field&&Number.isFinite(info.diffs[0].y)){
        series.push({r:a,x:field.value,y:metric.value})
        for(const r of peers){
          const match=P.compare(a,r,metric)
          if(match.ok&&match.diffs[0].id===field.id&&Number.isFinite(match.diffs[0].y))series.push({r,x:match.diffs[0].y,y:match.other.value})
        }
      }
      const metrics=(a.metrics||[]).filter(m=>m.split===s.split)
      const scores=b&&s.split==='test'?metrics.filter(m=>m!==metric):metrics
      host.innerHTML=`<header class="pr-title" ${mark(a,{},a.title)}><h2>${h(a.task.target||a.title)}</h2>${method(a)}${a.note?'<p>'+h(a.note)+'</p>':''}</header>
        ${b?comparison(a,b,metric,info,series,field):''}
        <div class="study-flow"><h3>${b?'First run':'Saved results'}</h3>${picker('pr-split','Split',splits,s.split)}
          <button class="light" data-export>JSON</button></div>
        ${scores.length?'<div class="pr-scores">'+scores.map(m=>score(a,m)).join('')+'</div>':!metrics.length?'<p>No saved score for this split.</p>':''}
        <section data-cases></section>`
      one('[data-export]').onclick=()=>download(a.analysis_id+'.json',JSON.stringify(a,null,2),'application/json')
      one('#pr-split').onchange=e=>{s.split=e.target.value;s.cell=s.filter=s.case=null;draw();locate()}
      if(one('#pr-metric'))one('#pr-metric').onchange=e=>{s.metric=e.target.value;draw()}
      rows=cases.filter(c=>c.split===s.split)
      current=rows.find(c=>P.key(c)===s.case)
      subset()
    }
    function subset(){
      const node=one('[data-cases]')
      host.classList.toggle('no-replay',!rows.length)
      if(!rows.length){current=null;s.case=null;node.innerHTML='<p>No cases supplied for this split. Only saved metrics are available.</p>';return}
      const match=c=>info?.ok&&info.paired.get(P.key(c))
      const paired=info?.ok&&s.split==='test'
      const options=[['','All cases']]
      const labeled=rows.some(c=>c.observed!=null)
      if(cls&&labeled)options.push(['wrong','Errors'])
      const conditionIds=[...new Set(rows.map(c=>c.condition_id).filter(Boolean))]
      if(conditionIds.length>1)for(const id of conditionIds)options.push(['condition/'+id,'Condition / '+conditionName(a,id)])
      if(cls&&labeled&&a.task.classes.length>2)for(const v of a.task.classes)options.push(['observed/'+v.id,'Observed / '+v.name])
      if(reg&&labeled)options.push(['residual','Largest absolute error'])
      if(paired)options.push(['different','Different predictions'])
      if(!options.some(([id])=>s.filter===id))s.filter=''
      filtered=rows.filter(c=>{
        if(s.cell&&cls){
          const [i,j]=s.cell.split(',').map(Number)
          return c.observed===a.task.classes[i]?.id&&c.predicted===a.task.classes[j]?.id
        }
        if(s.filter.startsWith('condition/'))return c.condition_id===s.filter.slice(10)
        if(s.filter.startsWith('observed/'))return c.observed===s.filter.slice(9)
        if(s.filter==='wrong')return c.observed!=null&&c.predicted!==c.observed
        if(s.filter==='different')return match(c)&&!P.equal(c.predicted,match(c).predicted)
        return true
      })
      const error=c=>c.observed==null?-1:Math.abs(c.observed-c.predicted)
      if(s.filter==='residual')filtered.sort((x,y)=>error(y)-error(x))
      if(!filtered.includes(current))current=filtered[0]
      s.case=current?P.key(current):null
      host.classList.toggle('no-replay',!current||!(current.input_range_s||current.target_range_s)||!track(a,current))
      offset=Math.max(0,Math.floor(filtered.indexOf(current)/30)*30)
      const chart=cls&&labeled?(a.task.classes.length<=100?C.matrix(a,rows,s.cell):'<p>More than 100 classes. Inspect the case table or filter errors.</p>'):reg&&labeled?picker('pr-mode','Plot',[['observed','Predictions'],['residual','Residuals']],s.plot)+C.regression(a,rows,s.plot==='residual',current,indices):''
      node.innerHTML=`<div class="pr-chart">${chart}</div><div class="study-flow">
        ${picker('pr-filter','Cases',options,s.filter)}
        <span>${filtered.length} of ${rows.length} cases</span>
        ${s.cell?'<span>'+s.cell.split(',').map((v,i)=>(i?'Predicted ':'Observed ')+h(a.task.classes[v]?.name)).join(' / ')+'</span><button class="light" data-clear-cell>Clear cell</button>':''}
        <button class="light" data-case-csv>CSV</button></div>
        <div data-case-detail></div><div class="study-scroll" data-list></div>`
      if(one('#pr-mode'))one('#pr-mode').onchange=e=>{s.plot=e.target.value;subset()}
      one('#pr-filter').onchange=e=>{s.filter=e.target.value;s.cell=null;current=null;subset();locate()}
      one('[data-case-csv]').onclick=()=>{
        const columns=[...new Set(rows.flatMap(c=>Object.keys(c)))]
        csv(a.analysis_id+'-cases',columns,filtered.map(c=>columns.map(k=>c[k]==null?'':value(c[k]))))
      }
      one('[data-case-detail]').innerHTML=detail(a,current,paired&&current?match(current):null)
      table()
      Memos.refresh()
    }
    function table(){
      const list=filtered.slice(offset,offset+30)
      const grouped=rows.some(c=>c.condition_id)
      one('[data-list]').innerHTML=`<table><thead><tr><th>Case</th>${grouped?'<th>Condition</th>':''}<th>Observed</th><th>Predicted</th>${reg?'<th>Error</th>':''}<th>Recording</th></tr></thead><tbody>
        ${list.map(c=>`<tr ${caseMark(a,c)} class="${c===current?'chosen':''}"><td><button data-case="${indices.get(c)}">${h(title(c))}</button></td>${grouped?'<td>'+h(conditionName(a,c.condition_id)||'-')+'</td>':''}<td>${h(label(a,c.observed))}</td><td>${h(label(a,c.predicted))}</td>${reg?'<td>'+number(c.observed==null?null:c.predicted-c.observed)+'</td>':''}<td>${h(c.recording_id)}</td></tr>`).join('')}</tbody></table>
        ${filtered.length>30?`<div class="study-flow"><button class="light" data-page="-30" ${offset?'':'disabled'}>Previous</button>${offset+1} - ${offset+list.length}<button class="light" data-page="30" ${offset+30<filtered.length?'':'disabled'}>Next</button></div>`:''}`
    }
    function locate(){
      player.pause()
      if(current)seek(current.input_range_s?'input':'target',false)
    }
    function seek(kind,play){
      if(!current)return
      const v=current[kind+'_range_s'],t=track(a,current)
      if(!v||!t||v[1]>t.duration)return
      s.range=kind
      linked(t,{recording_id:current.recording_id,entity_id:current.entity_id,start_s:v[0],end_s:v[1]},play&&!!t.playable,info?.ok?b:null)
    }
    host.onclick=e=>{
      const d=e.target.closest('[data-case],[data-cell],[data-page],[data-point],[data-range],[data-clear-cell]')?.dataset
      if(!d)return
      if('point' in d){
        const r=series[+d.point]?.r
        if(!r)return
        if(r===a)seek('input',false)
        else{
          const id=r===b?a.analysis_id:b.analysis_id
          const settings={analysis_id:r.analysis_id,compare_id:id,split:'test',case:s.case,metric:s.metric,range:'input'}
          Dock.openModule('soco.video',settings)
        }
        return
      }
      if(d.range)return seek(d.range,true)
      if(d.page){offset+=+d.page;table();return}
      if('cell' in d||'clearCell' in d){s.cell=s.cell===d.cell?null:d.cell;s.filter='';current=null}
      if('case' in d){
        current=cases[+d.case]
        if(!filtered.includes(current))s.cell=s.filter=null
      }
      subset()
      locate()
    }
    host.onkeydown=e=>{if(e.target.matches('circle')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}}
    const restore=s.case&&s.range
    draw()
    queueMicrotask(()=>{
      if(host.isConnected&&current)seek(restore&&current[restore+'_range_s']?restore:current.input_range_s?'input':'target',false)
    })
  }
  return {render}
})()

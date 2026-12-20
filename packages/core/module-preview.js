const ModulePreview=(()=>{
  function readiness(m){
    const reason=SocoModules.check(m)
    if(reason)return reason
    if(m.placeholder)return 'Coming soon'
    if(m.result_type==='comparison')return 'Ready to use'
    if(m.result_type&&!SavedViews.list(m.result_type).length)return 'Requires analysis results'
    return 'Ready to use'
  }
  function preview(host,m,settings){
    const {h,fmt,pct}=StudyUI
    const reports=m.result_type?SavedViews.list(m.result_type):[]
    const result=reports.find(r=>r.analysis_id===settings?.analysis_id)||reports[0]
    const second=reports.find(r=>r.analysis_id===settings?.compare_id)
    const status=readiness(m)
    const ready=status==='Ready to use'
    const bars=(values,labels)=>{
      const max=values.reduce((x,n)=>Math.max(x,Math.abs(n)),0)||1
      return values.map((v,i)=>'<div class="preview-bar"><span>'+h(labels[i])+'</span><div><i style="width:'+100*Math.abs(v)/max+'%"></i></div><b>'+fmt(v)+'</b></div>').join('')
    }
    const questions=m.result_type==='comparison'&&!settings?.analysis_id?QuestionAnnotations.questions():[]
    const ctx=m.result_type==='comparison'&&!settings?.analysis_id?ExperimentEditor.context():null
    const experiment=ctx?.questions.find(q=>q.question_id===settings?.experiment)||(!settings?.study&&ctx?.questions[0])
    const question=experiment||questions.find(q=>q.id===settings?.study)||questions[0]
    let content='',caption=''
    if(!ready){
      caption=m.placeholder?'':m.result_type?'Add a result JSON of type '+h(m.id==='soco.video'?'prediction or classification':m.result_type)+' in Project > Manage files.':'Check the required data in Technical details.'
    }else if(question){
      caption=h(question.title)
      try{
        const data=experiment?ExperimentView.data(experiment,ctx):QuestionView.result(question)
        content='<strong>'+h(data.a?.name||question.behavior)+'</strong><small>Time share / '+h(data.conditions.map(c=>c.name).join(' / '))+'</small>'
        content+=data.methods.filter(v=>v.active).map(method=>{
          const shares=method.groups.map(g=>g.share)
          const tracks=shares.map((v,i)=>'<i class="side-'+i+'" style="width:'+100*(v||0)+'%"></i>').join('')
          return '<div class="q-preview"><span>'+h(method.name)+'</span><div class="preview-bar">'+tracks+'</div><b>'+shares.map(pct).join(' / ')+'</b></div>'
        }).join('')
      }catch(e){content=h(e.message)}
    }else if(m.result_type==='comparison'&&!result){
      caption='New research question'
      content='Choose recording intervals and annotate states to compare behavior across conditions.'
    }else if(result){
      caption=reports.length+' saved result'+(reports.length===1?'':'s')+' | '+h(result.title)
      if(second)caption+=' vs '+h(second.title)
      const shared=second&&result.type!=='prediction'?ResultMatch.match(result,second).rows:[]
      if(result.type==='prediction'){
        content='<strong>'+h(result.task.target||result.task.kind)+'</strong><span>'+(result.predictor?.name?h(result.predictor.name)+' | ':'')+(result.metrics?.length||0)+' saved scores | '+(result.cases?.length||0)+' cases</span>'
      }else if(shared.length){
        const forecast=result.type==='classification'
        const values=forecast?ResultMatch.prediction(shared,result.conditions):ResultMatch.conditionShift(shared,result.conditions)
        content='<strong>'+shared.length+' matched '+(forecast?'test clips | '+values.different+' different predictions':'clips')+'</strong>'
        if(values&&values.first!=null&&values.second!=null){
          content+='<small>'+(forecast?'Balanced accuracy':'State share shift between conditions')+'</small>'
          content+=[result,second].map((r,i)=>{
            const value=i?values.second:values.first
            return '<div class="preview-bar"><span>'+h(ResultMatch.model(r))+'</span><div><i style="width:'+100*value+'%"></i></div><b>'+pct(value)+'</b></div>'
          }).join('')
        }
      }else if(result.type==='classification'){
        const test=ResultMatch.clips(result)
        const scores=result.conditions.map(c=>{
          const group=test.filter(row=>row.condition===c.id)
          return {name:c.name,n:group.length,k:group.filter(row=>row.predicted===row.condition).length}
        })
        content='<strong>Test clips by actual class</strong>'+scores.slice(0,5).map(({name,n,k})=>
          '<div class="preview-bar"><span>'+h(name)+'</span><div class="preview-score"><i style="width:'+(n?100*k/n:0)+'%"></i></div><b>'+k+' / '+n+'</b></div>').join('')+
          '<small>Blue: correct / Orange: incorrect</small>'
      }else if(result.type==='comparison'){
        const unit=result.effects[0].unit
        const sample=result.effects.filter(e=>e.unit===unit).slice(0,4)
        const max=Math.max(...sample.map(e=>Math.abs(e.estimate)))||1
        content='<strong>'+h(result.parameters?.direction||'Estimate')+' ('+h(unit)+')</strong>'+sample.map(e=>{
          const width=50*Math.abs(e.estimate)/max
          return '<div class="preview-bar"><span>'+h(e.state_id||e.metric)+'</span><div class="preview-effect"><i style="margin-left:'+(e.estimate<0?50-width:50)+'%;width:'+width+'%"></i></div><b>'+fmt(e.estimate)+'</b></div>'
        }).join('')
      }else content='<strong>'+h(result.model||result.run_id)+' / '+h(result.layer)+'</strong><span>'+result.rows.length+' result rows</span>'
    }else if(m.id==='soco.quick'){
      const rows=state.rows.filter(r=>r.ep===state.ep)
      const groups=state.names.map((name,i)=>({name,n:rows.filter(r=>r.labels[0]===i).length})).filter(g=>g.n).sort((a,b)=>b.n-a.n).slice(0,4)
      caption='Current recording | '+h(state.layer)+' | '+rows.length+' windows'
      content='<strong>Most frequent states before labeling</strong>'+bars(groups.map(g=>g.n),groups.map(g=>g.name))
    }
    host.innerHTML='<div class="module-ready" data-ready="'+ready+'">'+h(status)+'</div><div class="mod-caption">'+caption+'</div>'+content
  }
  return {readiness,preview}
})()

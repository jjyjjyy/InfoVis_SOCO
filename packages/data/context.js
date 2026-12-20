const AnalysisContext=(()=>{
  const text=v=>typeof v==='string'&&!!v.trim()
  const positive=n=>Number.isSafeInteger(n)&&n>0
  const layer=v=>['individual','pair','group'].includes(v)
  const fail=(ok,message)=>{if(!ok)throw Error(message)}
  const ref=x=>({id:x.id,revision:x.revision})
  const key=x=>JSON.stringify([x?.id,x?.revision])
  const resolve=(items,r)=>items.find(x=>key(x)===key(r))
  const empty=()=>({condition_sets:[],annotations:[],questions:[]})
  function unique(list,id,name,min=0){
    fail(Array.isArray(list)&&list.length>=min,'Check '+name+'.')
    const seen=new Set()
    for(const [i,v] of list.entries()){
      fail(v&&text(id(v))&&!seen.has(id(v)),name+' row '+(i+1)+' | Check for missing or duplicate ID.')
      seen.add(id(v))
    }
  }
  function validate(context){
    fail(context&&typeof context==='object'&&!Array.isArray(context),'Invalid analysis_context.')
    const ctx={...empty(),...context}
    for(const k of ['condition_sets','annotations']){
      unique(ctx[k],key,k)
      for(const v of ctx[k])fail(text(v.id)&&positive(v.revision),k+' requires id and revision.')
    }
    for(const set of ctx.condition_sets){
      unique(set.conditions,c=>c.id,'conditions',2)
      for(const c of set.conditions){
        fail(text(c.name)&&Array.isArray(c.members)&&c.members.length,'Each condition needs a name and members.')
        for(const [i,m] of c.members.entries()){
          const at=c.name+' member '+(i+1)+' | '
          fail(text(m?.recording_id),at+'Choose a recording.')
          if('entity_id' in m||'layer' in m)fail(text(m.entity_id)&&layer(m.layer),at+'Check layer and entity_id.')
          if('group_id' in m)fail(text(m.group_id),at+'Check group_id.')
          if('start_s' in m||'end_s' in m)fail([m.start_s,m.end_s].every(Number.isFinite)&&m.start_s>=0&&m.end_s>m.start_s,at+'Check start_s and end_s.')
        }
      }
      spans(set)
    }
    for(const a of ctx.annotations){
      fail(layer(a.layer)&&text(a.name),'Annotation requires layer and name.')
      for(const k of ['feature','criterion'])fail(a[k]==null||typeof a[k]==='string','Invalid annotation '+k+'.')
      unique(a.mappings,m=>m.run_id,'mappings',1)
      for(const m of a.mappings)unique(m.states,v=>v,'states for '+m.run_id,1)
    }
    unique(ctx.questions,q=>q.question_id,'analysis_context.questions')
    for(const q of ctx.questions){
      const set=resolve(ctx.condition_sets,q.condition_ref)
      fail(text(q.title)&&set&&resolve(ctx.annotations,q.annotation_ref),'Check title and definition revisions for '+q.question_id+'.')
      fail(['time_share','bout_rate','mean_duration'].includes(q.measure),'Invalid measure in '+q.question_id+'.')
      fail(['unit_mean','pooled_time','paired_group_mean'].includes(q.aggregation),'Invalid aggregation in '+q.question_id+'.')
      if(q.contrast!=null)fail(Array.isArray(q.contrast)&&q.contrast.length===2&&q.contrast[0]!==q.contrast[1]&&q.contrast.every(id=>set.conditions.some(c=>c.id===id)),'Check the contrast in '+q.question_id+'.')
    }
    return ctx
  }
  function spans(set){
    const rows=[]
    for(const [side,c] of set.conditions.entries())for(const m of c.members){
      const entry={...m,side,start:Math.round((m.start_s??0)*1e6),end:Math.round((m.end_s??Infinity)*1e6)}
      for(const p of rows){
        if(p.recording_id!==entry.recording_id||p.end<=entry.start||entry.end<=p.start)continue
        if(p.layer&&entry.layer&&(p.layer!==entry.layer||p.entity_id!==entry.entity_id))continue
        fail(p.side===side&&p.group_id===entry.group_id,'Conflicting conditions or groups overlap in '+entry.recording_id+'.')
      }
      rows.push(entry)
    }
    return rows
  }
  function scope(set,layerName){
    const list=spans(set)
    const missing=new Set(list)
    const intervals=(rec,id)=>{
      const merged=[]
      for(const row of list.filter(m=>m.recording_id===rec.recording_id&&(!m.layer||m.layer===layerName&&m.entity_id===id)).sort((a,b)=>a.start-b.start)){
        missing.delete(row)
        fail(row.end===Infinity||row.end<=rec.duration_us,'Range exceeds '+rec.recording_id+'.')
        const prev=merged.at(-1),end=Math.min(row.end,rec.duration_us)
        if(prev&&prev.side===row.side&&prev.group===row.group_id&&prev.end>=row.start)prev.end=Math.max(prev.end,end)
        else merged.push({side:row.side,start:row.start,end,group:row.group_id})
      }
      return merged
    }
    return {conditions:set.conditions,intervals,missing}
  }
  function paired(method,contrast,field,summary,byRecording=false){
    const groups=new Map()
    let unassigned=0
    for(const [i,side] of contrast.entries())for(const w of method.groups[side].rows){
      const unit=byRecording?w.rec:w.group
      if(!unit){unassigned++;continue}
      if(!groups.has(unit))groups.set(unit,contrast.map(()=>[]))
      groups.get(unit)[i].push(w)
    }
    const units=Array.from(groups,([id,sets])=>({id,values:sets.map(rows=>summary(rows)[field])}))
    const complete=units.filter(u=>u.values.every(Number.isFinite))
    const mean=i=>complete.length?complete.reduce((s,u)=>s+u.values[i],0)/complete.length:null
    const means=contrast.map((_,i)=>mean(i))
    return {complete,unassigned,excluded:units.length-complete.length,means,delta:complete.length&&contrast.length===2?means[1]-means[0]:null}
  }
  function fromReport(r){
    return r.conditions.map(({id,name})=>{
      const members=[]
      const clips=r.clips.filter(v=>v.condition===id).sort((a,b)=>a.recording_id.localeCompare(b.recording_id)||String(a.entity_id).localeCompare(String(b.entity_id))||a.start_s-b.start_s)
      for(const {recording_id,entity_id,start_s,end_s,group_id} of clips){
        const last=members.at(-1)
        if(last&&last.recording_id===recording_id&&last.entity_id===entity_id&&last.group_id===group_id&&start_s<=last.end_s)last.end_s=Math.max(last.end_s,end_s)
        else members.push({recording_id,start_s,end_s,...(group_id?{group_id}:{}),...(entity_id?{layer:r.layer,entity_id}:{})})
      }
      return {id,name,members}
    })
  }
  function next(list,base,value){
    const same=base&&Object.entries(value).every(([k,v])=>JSON.stringify(base[k])===JSON.stringify(v))
    if(same)return base
    const id=base?.id||value.id||crypto.randomUUID()
    const revision=1+Math.max(0,...list.filter(x=>x.id===id).map(x=>x.revision))
    const item={...value,id,revision}
    list.push(item)
    return item
  }
  return {validate,resolve,key,ref,empty,next,scope,paired,fromReport}
})()
if(typeof module!=='undefined')module.exports=AnalysisContext

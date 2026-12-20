const BehaviorQuestions=(()=>{
  const context=typeof module==='undefined'?AnalysisContext:require('./context')
  const text=x=>typeof x==='string'&&x.trim().length>0
  const unique=list=>Array.isArray(list)&&list.every(text)&&new Set(list).size===list.length
  const requireValue=(ok,msg)=>{if(!ok)throw Error(msg)}
  const layers=['individual','pair','group']
  const confidence=['Tentative','Partial','Reviewed']
  function validate(items){
    requireValue(Array.isArray(items)&&unique(items.map(q=>q?.id)),'Each question needs a unique id.')
    for(const q of items){
      requireValue(text(q.title)&&text(q.behavior)&&layers.includes(q.layer),'Specify the question, behavior and layer.')
      requireValue([text(q.analysis_id),text(q.split_recording),unique(q.recordings)&&q.recordings.length>=2].filter(Boolean).length===1,'Choose a comparison, one split recording or at least two distinct recordings.')
      requireValue(Array.isArray(q.mappings)&&unique(q.mappings.map(m=>m?.run_id)),'Each model can have one definition per question.')
      for(const m of q.mappings){
        requireValue(unique(m.states)&&m.states.length&&confidence.includes(m.confidence),'Check state IDs and confidence for '+m.run_id+'.')
        requireValue(m.note==null||typeof m.note==='string','Expected a model note.')
      }
      for(const k of ['note','criterion','feature'])requireValue(q[k]==null||typeof q[k]==='string','Expected text for '+k+'.')
    }
    return items
  }

  function scope(q,store,reports){
    const {recordings}=store.metadata
    if(q.set)return context.scope(q.set,q.layer)
    if(q.split_recording){
      const rec=recordings.find(r=>r.recording_id===q.split_recording)
      requireValue(rec,'Missing recording '+q.split_recording+'.')
      const mid=Math.floor(rec.duration_us/2)
      return {conditions:[{id:'A',name:'First half'},{id:'B',name:'Last half'}],
        intervals:r=>r!==rec?[]:[{start:0,end:mid,side:0},{start:mid,end:rec.duration_us,side:1}]}
    }
    if(q.recordings){
      const conditions=q.recordings.map(id=>{
        const r=recordings.find(x=>x.recording_id===id)
        requireValue(r,'Missing recording '+id+'.')
        return {id,name:r.name||id}
      })
      return {conditions,intervals:rec=>{
        const side=q.recordings.indexOf(rec.recording_id)
        return side<0?[]:[{start:0,end:rec.duration_us,side}]
      }}
    }
    const result=reports.find(r=>r.analysis_id===q.analysis_id&&r.layer===q.layer&&r.type==='comparison')
    requireValue(result?.conditions.length>=2&&result.clips?.length,'Choose a saved comparison with conditions and clip times.')
    const set={conditions:context.fromReport(result)}
    return {...context.scope(set,q.layer),source:result}
  }

  function prepare(q,store,labels,reports=[]){
    const {runs,recordings,features,sets}=store.metadata
    const {layer}=q
    requireValue(sets[layer]?.length&&labels?.length,'This project has no '+layer+' states.')
    const {conditions,intervals,source,missing}=scope(q,store,reports)
    const methods=Array.from(runs,({run_id:id,name})=>({id,name:reports.find(a=>a.run_id===id&&a.model)?.model||name||id,states:new Set()}))
    const windows=[]
    let requested=0
    for(const [ep,rec] of recordings.entries()){
      for(const slot of sets[layer].keys()){
        const entity=store.entity(ep,layer,slot)
        const values=store.query({ep,layer,index:slot})
        if(!values.length)continue
        const spans=intervals(rec,entity)
        if(!spans.length)continue
        if(q.set)requested+=spans.reduce((sum,s)=>sum+s.end-s.start,0)
        let j=0
        for(const row of values){
          const a=row.start_us-rec.origin_us,b=row.end_us-rec.origin_us
          const states=methods.map(m=>{
            const state=labels[row.states[m.id]]
            if(state!=null)m.states.add(state)
            return state
          })
          while(j<spans.length&&spans[j].end<=a)j++
          for(let i=j;i<spans.length&&spans[i].start<b;i++){
            const {start,end,side}=spans[i]
            const lo=Math.max(a,start),hi=Math.min(b,end)
            if(lo>=hi)continue
            if(!q.set)requested+=hi-lo
            windows.push({start:lo,end:hi,side,ep,entity,rec:rec.recording_id,states,values:row.features,group:spans[i].group})
          }
        }
      }
    }
    const available=methods.map((m,i)=>({...m,index:i,states:labels.filter(n=>m.states.has(n))})).filter(m=>m.states.length)
    requireValue(available.length&&windows.length,'No states in the requested recording intervals.')
    const fields=features[layer].filter(f=>!['embedding_x','embedding_y','duration_s'].includes(f.feature_id)&&windows.some(w=>Number.isFinite(w.values[f.feature_id])))
    return {methods:available,conditions,windows,fields,source,requested,missing:[...missing||[]]}
  }

  const duration=w=>w.end-w.start
  const seconds=us=>us/1e6
  function mean(windows,key){
    let total=0,weight=0
    for(const w of windows){
      const v=w.values[key]
      if(!Number.isFinite(v))continue
      total+=v*duration(w)
      weight+=duration(w)
    }
    return weight?total/weight:null
  }
  function summarize(rows,field){
    const exposure=rows.reduce((n,w)=>n+duration(w),0)
    const bouts=[]
    let time=0
    const hits=[]
    for(const w of rows){
      if(!w.hit)continue
      time+=duration(w)
      hits.push(w)
      const last=bouts.at(-1)
      if(last&&last.group===w.group&&last.rec===w.rec&&last.entity===w.entity&&last.end===w.start)last.end=w.end
      else bouts.push({ep:w.ep,rec:w.rec,entity:w.entity,side:w.side,start:w.start,end:w.end,...(w.group?{group:w.group}:{})})
    }
    const n=bouts.length
    const lengths=bouts.map(duration).sort((a,b)=>a-b)
    return {rows,bouts,n,exposure:seconds(exposure),time:seconds(time),share:exposure?time/exposure:null,
      rate:exposure?n*60e6/exposure:null,average:n?seconds(time/n):null,
      median:n?seconds((lengths[(n-1)>>1]+lengths[n>>1])/2):null,longest:n?seconds(lengths[n-1]):null,
      feature:mean(hits,field),baseline:mean(rows,field)}
  }
  function compare(q,data){
    const {methods,windows,fields}=data
    const field=fields.find(f=>f.feature_id===q.feature)
    const defined=methods.map(method=>{
      const mapping=q.mappings.find(m=>m.run_id===method.id)
      const missing=mapping?.states.filter(s=>!method.states.includes(s))||[]
      return {...method,mapping,missing,active:!!mapping&&!missing.length}
    })
    const assigned=defined.filter(m=>m.active)
    const shared=windows.filter(w=>assigned.every(m=>w.states[m.index]!=null))
    const summaries=defined.map(m=>{
      if(!m.active)return m
      const selected=new Set(m.mapping.states)
      const rows=shared.map(w=>({...w,hit:selected.has(w.states[m.index])}))
      const groups=data.conditions.map((_,side)=>summarize(rows.filter(w=>w.side===side),field?.feature_id))
      return {...m,groups}
    })
    const absent=q.mappings.filter(m=>!methods.some(item=>item.id===m.run_id))
    const covered=shared.reduce((n,w)=>n+duration(w),0)
    return {...data,methods:summaries,field,absent,shared,excluded:seconds(data.requested-covered)}
  }
  function usesUnitIds(data){
    return data.conditions.some(c=>c.members?.some(m=>m.group_id))||
      !!data.methods.find(m=>m.active)?.groups.some(g=>g.rows.some(w=>w.group))
  }
  function outcomes(data,key,contrast=data.conditions.length===2?[0,1]:[],paired=false){
    const pair=contrast.length===2&&contrast[0]!==contrast[1]&&contrast.every(i=>data.conditions[i])
    const sides=pair?contrast:data.conditions.map((_,i)=>i)
    const byRecording=paired&&!usesUnitIds(data)
    const rows=data.methods.map(m=>{
      if(!m.active)return {method:m}
      const units=paired?context.paired(m,sides,key,summarize,byRecording):null
      const values=units?units.means:sides.map(i=>m.groups[i].exposure?m.groups[i][key]:null)
      const delta=pair&&values.every(Number.isFinite)?values[1]-values[0]:null
      return {method:m,values,units,delta}
    })
    return {rows,key,paired,pair,sides,conditions:sides.map(i=>data.conditions[i])}
  }
  function byRecording(data){
    const assignments=data.methods.filter(m=>m.active)
    if(!assignments.length)return []
    const recordings=new Map()
    for(const m of assignments){
      for(const [side,group] of m.groups.entries()){
        for(const row of group.rows){
          if(!recordings.has(row.rec))recordings.set(row.rec,new Map())
          const runs=recordings.get(row.rec)
          if(!runs.has(m.id))runs.set(m.id,data.conditions.map(()=>[]))
          runs.get(m.id)[side].push(row)
        }
      }
    }
    if(recordings.size<2)return []
    const pairs=[]
    for(const [rec,runs] of recordings){
      if(!runs.get(assignments[0].id).every(rows=>rows.length))continue
      const methods=assignments.map(m=>({...m,groups:runs.get(m.id).map(rows=>summarize(rows,data.field?.feature_id))}))
      pairs.push({rec,methods})
    }
    return pairs
  }
  function profile(data,method,field){
    const rows=new Map(method.states.map(id=>[id,[]]))
    for(const w of data.windows)rows.get(w.states[method.index])?.push(w)
    return [...rows].map(([id,list])=>({id,time:seconds(list.reduce((s,w)=>s+duration(w),0)),mean:mean(list,field)}))
  }
  function intervalStats(group,interval,key,index){
    const states=new Map()
    let time=0,observed=0,sum=0,weight=0
    for(const w of group.rows){
      if(w.ep!==interval.ep||w.entity!==interval.entity)continue
      const dt=Math.min(interval.end,w.end)-Math.max(interval.start,w.start)
      if(dt<=0)continue
      observed+=dt
      const state=w.states?.[index]
      if(state!=null)states.set(state,(states.get(state)||0)+dt)
      if(w.hit)time+=dt
      if(Number.isFinite(w.values[key])){sum+=w.values[key]*dt;weight+=dt}
    }
    return {share:observed?time/observed:null,exposure:seconds(observed),time:seconds(time),mean:weight?sum/weight:null,
      states:Array.from(states,([id,dt])=>({id,time:seconds(dt)}))}
  }
  function bins(group,width=60){
    const result=[]
    for(const row of group.rows){
      const size=width*1e6
      for(let t=Math.floor(row.start/size)*size;t<row.end;t+=size){
        let item=result.at(-1)
        if(!item||item.rec!==row.rec||item.entity!==row.entity||item.bin!==t||item.end<row.start){
          item={bin:t,rec:row.rec,ep:row.ep,side:row.side,entity:row.entity,start:Math.max(row.start,t),end:0,hit:0,total:0}
          result.push(item)
        }
        item.end=Math.min(t+size,row.end)
        const d=item.end-Math.max(t,row.start)
        item.total+=d
        if(row.hit)item.hit+=d
      }
    }
    return result.map(r=>({...r,share:r.hit/r.total}))
  }
  return {validate,prepare,compare,summarize,usesUnitIds,outcomes,byRecording,profile,bins,intervalStats,confidence,seconds}
})()
if(typeof module!=='undefined')module.exports=BehaviorQuestions

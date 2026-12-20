const Contrast=(()=>{
  const D=typeof module==='undefined'?BehaviorData:require('./observations.js')
  const header=['segment_id','recording_id','start_s','end_s','condition','group_id','layer','entity_id','condition_name']
  const sum=values=>values.reduce((x,y)=>x+y,0)
  const mean=values=>values.length?sum(values)/values.length:null
  function labels(text,data){
    const rows=D.table(text,header.slice(0,5))
    return validate(rows,data)
  }
  function validate(rows,data){
    const names={},seen=new Set(),groups=new Map(),tracks=new Map()
    const entities=new Set(data.rows.map(r=>D.key(r.rec,r.layer,r.entity)))
    if(!rows.length)throw Error('Add at least one interval.')
    const result=rows.map((r,i)=>{
      const row='Label '+(i+1)+' | '
      const {segment_id:id,recording_id:rec,condition:side}=r
      const layer=r.layer||'',entity=r.entity_id||'',group=r.group_id||''
      if(!id||seen.has(id))throw Error(row+'Use a unique segment ID.')
      seen.add(id)
      if(!data.lengths.has(rec))throw Error(row+'Unknown recording '+rec+'.')
      if(!['A','B','Exclude'].includes(side))throw Error(row+'Use A, B or Exclude.')
      if((entity||layer)&&!entities.has(D.key(rec,layer,entity)))throw Error(row+'Check layer and entity ID.')
      const a=D.us(D.number(r.start_s,row+'Start')),b=D.us(D.number(r.end_s,row+'End'))
      if(a<0||a>=b||b>data.lengths.get(rec))throw Error(row+'Use a range within 0 - '+data.lengths.get(rec)/1e6+' s.')
      if(r.condition_name&&side!=='Exclude'){
        if(names[side]&&names[side]!==r.condition_name)throw Error(row+'Inconsistent condition name.')
        names[side]=r.condition_name
      }
      const target=D.key(rec,layer,entity)
      if(side!=='Exclude'){
        if(groups.has(target)&&groups.get(target)!==group)throw Error(row+'Use one group per recording and target.')
        groups.set(target,group)
      }
      if(!tracks.has(rec))tracks.set(rec,[])
      const s={id,rec,a,b,side,group,entity,layer,line:i+1}
      tracks.get(rec).push(s)
      return s
    })
    for(const list of tracks.values()){
      list.sort((a,b)=>a.a-b.a)
      const last=new Map()
      let global,latest
      for(const s of list){
        const k=D.key(s.layer,s.entity)
        const prev=!s.entity?latest:global&&global.b>s.a?global:last.get(k)
        if(prev&&prev.b>s.a)throw Error('Labels '+prev.line+' and '+s.line+' overlap. Split the intervals first.')
        if(!latest||latest.b<s.b)latest=s
        if(s.entity)last.set(k,s)
        global=s.entity?global:s
      }
    }
    return {segments:result,names:{A:names.A||'Condition 1',B:names.B||'Condition 2'}}
  }
  const exportLabels=plan=>plan.segments.map(s=>[s.id,s.rec,s.a/1e6,s.b/1e6,s.side,s.group,s.layer,s.entity,plan.names[s.side]||''])
  function groupBy(rows,fn){
    const groups=new Map()
    for(const r of rows){
      const k=fn(r)
      if(!groups.has(k))groups.set(k,[])
      groups.get(k).push(r)
    }
    return groups
  }
  function common(rows,runs){
    if(runs.length===1)return rows.filter(r=>r.run===runs[0])
    const ids=new Map()
    for(const r of rows)if(runs.includes(r.run))ids.set(r.id,(ids.get(r.id)||0)+1)
    return rows.filter(r=>runs.includes(r.run)&&ids.get(r.id)===runs.length)
  }
  function labelRows(rows,plan){
    const segments=groupBy(plan.segments.filter(s=>s.side!=='Exclude'),s=>s.rec)
    const tracks=groupBy(rows,r=>D.key(r.rec,r.layer,r.entity))
    const list=[]
    for(const track of tracks.values()){
      const {rec,entity,layer}=track[0]
      const matching=(segments.get(rec)||[]).filter(s=>!s.entity||s.entity===entity&&s.layer===layer).sort((x,y)=>x.a-y.a)
      let next=0
      for(const s of matching){
        while(next<track.length&&track[next].b<=s.a)next++
        const parts=[]
        for(let j=next;j<track.length&&track[j].a<s.b;j++){
          const r=track[j]
          parts.push({r,a:Math.max(s.a,r.a),b:Math.min(s.b,r.b)})
        }
        list.push({s,parts,entity,layer})
      }
    }
    return list
  }
  function analyze(rows,plan,seconds,states){
    const size=D.us(seconds),names=new Map(states.map((v,i)=>[v,i]))
    if(!Number.isSafeInteger(size)||size<1)throw Error('Choose a positive clip duration.')
    const sections=labelRows(rows,plan),clips=[],totals={A:0,B:0}
    let count=0
    for(const {s,parts,entity,layer} of sections){
      const n=Math.ceil((s.b-s.a)/size)
      count+=n
      if(count>20000||count*states.length>1500000)throw Error('Choose longer clips or a smaller sample.')
      let start=0
      for(let i=0;i<n;i++){
        const a=s.a+i*size,b=Math.min(s.b,a+size)
        const times=states.map(()=>0),items=[]
        let complete=b-a===size,observed=0
        while(start<parts.length&&parts[start].b<=a)start++
        for(let j=start;j<parts.length&&parts[j].a<b;j++){
          const {r}=parts[j]
          const length=Math.min(r.b,b)-Math.max(r.a,a)
          const code=names.get(r.state)
          observed+=length
          times[code]+=length
          items.push(r)
          if(r.a<a||r.b>b)complete=false
        }
        const shares=times.map(t=>observed?t/observed:0)
        const id=[s.rec,layer,entity,s.id,a,b].map(encodeURIComponent).join('/')
        totals[s.side]+=observed
        clips.push({id,a,b,s,entity,layer,shares,times,items,observed,complete:complete&&observed===size,index:i,fold:Math.floor(5*i/n)})
      }
    }
    const used=sum(Object.values(totals)),duration=sum(rows.map(r=>r.b-r.a))
    return {clips,sections,states,totals,excluded:duration-used,rows}
  }
  function measure(parts,choice){
    if(choice.metric){
      const valid=parts.filter(p=>p.a===p.r.a&&p.b===p.r.b&&Number.isFinite(p.r.v[choice.metric]))
      return {value:mean(valid.map(p=>p.r.v[choice.metric])),n:valid.length}
    }
    let den=0,num=0
    for(const {a,b,r} of parts){den+=b-a;if(r.state===choice.state)num+=b-a}
    return {value:den?100*num/den:null,n:den/1e6}
  }
  function summarize(result,choice){
    const both=sections=>{
      const [a,b]=['A','B'].map(side=>measure(sections.filter(t=>t.s.side===side).flatMap(t=>t.parts),choice))
      return {a,b,delta:a.value===null||b.value===null?null:b.value-a.value}
    }
    const groups=[...groupBy(result.sections,t=>t.s.group||t.s.rec)].map(([name,sections])=>({name,sections,...both(sections)}))
    const named=result.sections.every(t=>t.s.group)
    const pairs=groups.filter(g=>g.delta!=null)
    const valid=pairs.length?pairs:groups
    const means=['a','b'].map(k=>mean(valid.map(g=>g[k].value).filter(v=>v!=null)))
    return {groups,paired:pairs.length,means,named,delta:means.includes(null)?null:means[1]-means[0],pool:both(result.sections)}
  }
  function vectors(result){
    return result.clips.map(c=>{
      const x=c.shares.slice()
      return {x,side:Number(c.s.side==='B'),group:c.s.group,rec:c.s.rec,id:c.id,index:c.index,fold:c.fold,complete:c.complete}
    })
  }
  return {header,labels,validate,exportLabels,groupBy,analyze,common,summarize,measure,vectors,mean,sum,labelRows}
})()
if(typeof module!=='undefined')module.exports=Contrast

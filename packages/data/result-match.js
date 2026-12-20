const ResultMatch=(()=>{
  const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v
  const key=v=>JSON.stringify(stable(v))
  const us=t=>Math.round(t*1e6)
  const signature=r=>key([r.type,r.layer,r.question_id||null,r.parameters||{},
    r.conditions?.map(c=>[c.id,c.name]).sort((a,b)=>a[0].localeCompare(b[0]))])
  const model=r=>r.model||r.run_id
  const forecast=r=>r.type==='classification'
  const clips=r=>(r.clips||[]).filter(c=>!forecast(r)||c.split==='test')
  const clipKey=c=>key([c.recording_id,c.entity_id??null,us(c.start_s),us(c.end_s)])
  const reason=(a,b)=>{
    if(!a||!b)return 'Select two results.'
    if(a.run_id===b.run_id)return 'Choose a different clustering run.'
    if(!['comparison','classification'].includes(a.type)||a.type!==b.type)return 'Choose the same analysis type.'
    if(a.layer!==b.layer)return 'Choose the same layer.'
    if(signature(a)!==signature(b))return 'The question, conditions or analysis settings differ.'
    return ''
  }
  function index(rows){
    const map=new Map()
    for(const c of rows){
      const k=clipKey(c)
      map.set(k,map.has(k)?null:c)
    }
    return map
  }
  function match(a,b){
    const error=reason(a,b)
    if(error)return {error,rows:[]}
    const left=clips(a),right=clips(b),one=index(left),two=index(right)
    const rows=[]
    for(const [k,x] of one){
      const y=two.get(k)
      if(!x||!y||x.condition!==y.condition||(x.fold??null)!==(y.fold??null))continue
      const hit1=x.predicted===x.condition,hit2=y.predicted===y.condition
      rows.push({x,y,diff:x.predicted!==y.predicted,cell:(hit1?0:2)+(hit2?0:1)})
    }
    rows.sort((a,b)=>a.x.recording_id.localeCompare(b.x.recording_id)||a.x.start_s-b.x.start_s||a.x.end_s-b.x.end_s)
    return {rows,left:left.length,right:right.length,error:rows.length?'':'No unique matching clips with the same subject, times, condition and fold.'}
  }
  function candidates(a,results){
    return results.filter(b=>!reason(a,b)&&match(a,b).rows.length)
  }
  function score(rows,classes){
    const count=new Map(classes.map(c=>[c.id,[0,0]]))
    for(const row of rows){
      const pair=count.get(row.condition)
      pair[0]++
      if(row.predicted===row.condition)pair[1]++
    }
    if([...count.values()].some(([n])=>!n))return null
    return [...count.values()].reduce((s,[n,k])=>s+k/n,0)/classes.length
  }
  function prediction(rows,classes){
    const cells=[0,0,0,0]
    let different=0
    for(const r of rows){
      cells[r.cell]++
      if(r.diff)different++
    }
    const [first,second]=['x','y'].map(side=>score(rows.map(r=>r[side]),classes))
    return {cells,different,first,second}
  }
  const effectKey=(r,e)=>key([e.effect_id,e.metric,e.unit,e.contrast||r.conditions.map(c=>c.id)])
  function measures(a,b){
    const map=new Map(b.effects.filter(e=>e.state_id==null).map(e=>[effectKey(b,e),e]))
    return a.effects.filter(e=>e.state_id==null).flatMap(x=>{
      const y=map.get(effectKey(a,x))
      return y?[{x,y,delta:y.estimate-x.estimate}]:[]
    })
  }
  function savedEffects(a,reports){
    if(a.type!=='comparison'||!a.question_id)return []
    const context=r=>key([r.dataset_id,r.condition_ref,r.annotation_ref])
    const scope=context(a)
    const peers=reports.filter(b=>b!==a&&!reason(a,b)&&scope===context(b)).filter(b=>{
      if(!a.clips?.length&&!b.clips?.length)return true
      const paired=match(a,b)
      return paired.rows.length>0&&paired.rows.length===paired.left&&paired.rows.length===paired.right
    })
    return a.effects.filter(e=>e.state_id==null).map(effect=>{
      const id=effectKey(a,effect)
      const rows=[{report:a,effect}]
      for(const report of peers){
        const e=report.effects.find(v=>v.state_id==null&&effectKey(report,v)===id)
        if(e)rows.push({report,effect:e})
      }
      const contrast=effect.contrast||a.conditions.map(c=>c.id)
      return {effect,rows,conditions:contrast.map(id=>a.conditions.find(c=>c.id===id))}
    }).filter(group=>group.rows.length>1||group.effect.interpretation)
  }
  function conditionShift(rows,conditions){
    if(conditions.length!==2||!rows.length)return null
    const sets=conditions.map(c=>rows.filter(r=>r.x.condition===c.id))
    if(sets.some(group=>!group.length))return null
    function distance(side){
      const n=rows[0][side].shares?.length
      if(!n||rows.some(r=>r[side].shares?.length!==n))return null
      const [a,b]=sets.map(group=>{
        const means=Array(n).fill(0)
        for(const row of group)row[side].shares.forEach((v,i)=>means[i]+=v/group.length)
        return means
      })
      return Math.min(1,a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/2)
    }
    const first=distance('x'),second=distance('y')
    return first==null||second==null?null:{first,second,counts:sets.map(g=>g.length)}
  }
  function grouping(rows){
    if(rows.length<2)return {score:null,values:[]}
    const first=new Map(),second=new Map(),both=new Map()
    const add=(map,id)=>map.set(id,(map.get(id)||0)+1)
    for(const {a,b} of rows){
      add(first,a)
      add(second,b)
      add(both,key([a,b]))
    }
    const values=rows.map(({a,b})=>
      (first.get(a)+second.get(b)-2*both.get(key([a,b])))/(rows.length-1))
    const score=values.reduce((s,v)=>s+v,0)/values.length
    return {score,values}
  }
  return {model,match,candidates,score,reason,prediction,measures,savedEffects,conditionShift,grouping,clips}
})()
if(typeof module!=='undefined')module.exports=ResultMatch

const PredictionData=(()=>{
  const text=v=>typeof v==='string'&&!!v.trim()
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
  const num=Number.isFinite
  const split=s=>['test','validation','train'].includes(s)
  const check=(ok,field)=>{if(!ok)throw Error('Invalid or missing '+field+'.')}
  const key=c=>JSON.stringify([c.case_id,c.split,c.fold??null,c.repeat??null])
  const range=x=>Array.isArray(x)&&x.length===2&&x.every(num)&&x[0]>=0&&x[1]>x[0]
  const ref=x=>text(x?.id)&&Number.isInteger(x.revision)&&x.revision>0
  const pathValue=(p,path)=>path.reduce((v,k)=>obj(v)&&Object.hasOwn(v,k)?v[k]:undefined,p)
  function probabilities(p,ids){
    return obj(p)&&Object.keys(p).length===ids.size&&
      Object.keys(p).every(k=>ids.has(k)&&num(p[k])&&p[k]>=0&&p[k]<=1)&&
      Math.abs(Object.values(p).reduce((n,x)=>n+x,0)-1)<=.001
  }
  function validate(r){
    check(r.schema===2&&r.type==='prediction','prediction schema 2')
    for(const k of ['analysis_id','title','dataset_id','question_id'])check(text(r[k]),k)
    const {task:t,predictor,parameters,validation:v}=r
    check(text(t?.kind),'task.kind')
    if(t.target!=null)check(text(t.target),'task.target')
    if(predictor!=null)check(obj(predictor)&&(predictor.name==null||text(predictor.name)),'predictor.name')
    if(parameters!=null)check(obj(parameters),'parameters')
    if(v!=null)check(obj(v),'validation')
    if('layer' in r||'run_id' in r)check(text(r.run_id)&&['individual','pair','group'].includes(r.layer),'run_id and layer')
    for(const k of ['condition_ref','annotation_ref'])if(k in r)check(ref(r[k]),k)
    for(const k of ['method','split_unit','split_id'])check(v?.[k]==null||text(v[k]),'validation.'+k)
    check(Array.isArray(r.parameter_info??[]),'parameter_info')
    for(const [i,p] of (r.parameter_info||[]).entries()){
      check(Array.isArray(p?.path)&&p.path.length&&p.path.every(text)&&pathValue(parameters,p.path)!==undefined&&text(p.label)&&(p.unit==null||typeof p.unit==='string'),'parameter_info row '+(i+1))
    }
    const cls=t.kind==='classification',reg=t.kind==='regression'
    const classes=new Set()
    if(cls){
      check(Array.isArray(t.classes)&&t.classes.length>=2,'task.classes')
      for(const [i,c] of t.classes.entries()){
        check(text(c?.id)&&text(c.name)&&!classes.has(c.id),'task.classes row '+(i+1)+' id or name')
        classes.add(c.id)
      }
      if(t.positive_class!=null)check(classes.has(t.positive_class),'task.positive_class')
    }
    if(reg)check(text(t.unit),'task.unit')
    const {metrics=[],cases=[]}=r
    check(Array.isArray(metrics)&&Array.isArray(cases)&&(metrics.length||cases.length),'metrics or cases')
    const metricsSeen=new Set()
    for(const [i,m] of metrics.entries()){
      const at='metrics row '+(i+1)+' | '
      check(obj(m),at+'object')
      for(const k of ['id','name','sample_unit'])check(text(m[k]),at+k)
      check(typeof m.unit==='string',at+'unit')
      check(split(m.split),at+'split')
      const id=JSON.stringify([m.id,m.split])
      check(!metricsSeen.has(id),at+'duplicate id and split')
      metricsSeen.add(id)
      check(m.n===null||Number.isInteger(m.n)&&m.n>=0,at+'n')
      check(['lower','higher','none'].includes(m.better),at+'better')
      check(num(m.value)||m.value===null&&text(m.reason),at+'value or reason')
      if(m.baseline!=null)check(text(m.baseline.name)&&num(m.baseline.value),at+'baseline')
      const b=m.interval
      if(b!=null)check(num(b.low)&&num(b.high)&&b.low<=b.high&&num(b.level)&&b.level>0&&b.level<=1&&text(b.method),at+'interval')
    }
    const seen=new Set()
    for(const [i,c] of cases.entries()){
      const at='cases row '+(i+1)+' | '
      check(text(c?.case_id),at+'case_id')
      check(split(c.split),at+'split')
      for(const k of ['repeat','fold'])if(c[k]!=null)check(text(c[k])||Number.isInteger(c[k]),at+k)
      check(!seen.has(key(c)),at+'duplicate case_id, split, fold, repeat')
      seen.add(key(c))
      for(const k of ['recording_id','entity_id','condition_id'])if(c[k]!=null)check(text(c[k]),at+k)
      for(const k of ['observed','predicted']){
        if(k==='observed'&&c[k]==null)continue
        check(cls?classes.has(c[k]):reg?num(c[k]):k in c,at+k)
      }
      for(const k of ['input_range_s','target_range_s'])if(c[k]!=null)check(range(c[k]),at+k)
      const p=c.probabilities
      if(p!=null)check(cls&&probabilities(p,classes),at+'probabilities')
    }
    return r
  }
  function decode(r,rows){
    return rows.map((row,i)=>{
      const c={}
      for(const [k,v] of Object.entries(row)){
        if(!v.trim())continue
        if(['analysis_id','run_id'].includes(k)){check(v===r[k],'cases row '+(i+1)+' | '+k);continue}
        try{
          const json=['input_range_s','target_range_s','probabilities'].includes(k)||['predicted','observed'].includes(k)&&r.task?.kind!=='classification'
          Object.defineProperty(c,k,{value:json?JSON.parse(v):v,enumerable:true})
        }catch{throw Error('cases row '+(i+1)+' | Invalid JSON for '+k+'.')}
      }
      return c
    })
  }
  function settings(r){
    const entries=[]
    function visit(value,path){
      if(obj(value)&&Object.keys(value).length){
        for(const [k,v] of Object.entries(value))visit(v,[...path,k])
      }else if(path.length){
        const id=JSON.stringify(path)
        const p=r.parameter_info?.find(f=>JSON.stringify(f.path)===id)
        entries.push({id,path:'parameters.'+path.join('.'),value,name:p?.label||path.join('.'),unit:p?.unit??(path.at(-1).endsWith('_s')?'s':'')})
      }
    }
    visit(r.parameters,[])
    return entries
  }
  function timing(r,c){
    const a=c.input_range_s,b=c.target_range_s
    const issues=[]
    for(const [k,x] of [['input_duration_s',a&&a[1]-a[0]],['target_duration_s',b&&b[1]-b[0]],['gap_s',a&&b&&b[0]-a[1]]]){
      if(num(x)&&num(r.parameters?.[k])&&Math.abs(r.parameters[k]-x)>1e-6)issues.push(k)
    }
    return issues
  }
  const canonical=v=>Array.isArray(v)?v.map(canonical):obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v
  const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b))
  function taskKey(task){
    if(task.kind!=='classification')return task
    return {...task,classes:[...task.classes].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)}
  }
  function compare(a,b,metric){
    const diffs=[],issues=[]
    const sameTask=equal(taskKey(a.task),taskKey(b.task))
    for(const k of ['dataset_id','question_id','task','validation','conditions','condition_names','condition_ref','annotation_ref','layer','run_id','predictor']){
      const same=k==='task'?sameTask:equal(a[k],b[k])
      if(!same)diffs.push({path:k,x:a[k],y:b[k],factor:k==='run_id'||k==='predictor'})
    }
    const left=new Map(settings(a).map(f=>[f.id,f])),right=new Map(settings(b).map(f=>[f.id,f]))
    for(const id of new Set([...left.keys(),...right.keys()])){
      const x=left.get(id),y=right.get(id)
      if(!equal(x?.value,y?.value)||x?.unit!==y?.unit)diffs.push({path:(x||y).path,id,x:x?.value,y:y?.value,unit:x?.unit,otherUnit:y?.unit,factor:!!x&&!!y&&x.unit===y.unit})
    }
    if(!equal(a.validation,b.validation))issues.push('Different evaluation splits or validation plans.')
    if(!sameTask)issues.push('Different targets, class definitions or units.')
    if(diffs.length!==1||!diffs[0]?.factor)issues.push('Expected one change in a predictor, run or argument.')
    if([a,b].some(r=>!r.task.target||!r.predictor?.name))issues.push('Missing target or predictor name.')
    if([a,b].some(r=>['method','split_id','split_unit'].some(k=>!r.validation?.[k])))issues.push('Missing evaluation split details.')
    const other=b.metrics?.find(m=>m.split==='test'&&m.id===metric?.id)
    if(!metric||metric.split!=='test'||!other||!['unit','better','sample_unit'].every(k=>other[k]===metric[k]))issues.push('No matching test metric and units.')
    else if(metric.value==null||other.value==null)issues.push('Score unavailable.')
    const tests=r=>(r.cases||[]).filter(c=>c.split==='test')
    const one=tests(a),two=tests(b),lookup=new Map(two.map(c=>[key(c),c]))
    const gap=diffs.some(d=>d.id==='["gap_s"]')
    const paired=new Map()
    for(const c of one){
      const d=lookup.get(key(c))
      if(!d||c.observed==null||!['recording_id','entity_id','target_range_s','observed','condition_id'].every(k=>equal(c[k],d[k])))continue
      if(timing(a,c).length||timing(b,d).length)continue
      if(gap){
        if(!c.input_range_s||!d.input_range_s||!c.target_range_s||!num(a.parameters?.gap_s)||!num(b.parameters?.gap_s)||Math.abs(c.input_range_s[1]-c.input_range_s[0]-d.input_range_s[1]+d.input_range_s[0])>1e-6)continue
      }else if(!equal(c.input_range_s,d.input_range_s))continue
      paired.set(key(c),d)
    }
    if(!paired.size||one.length!==paired.size||two.length!==paired.size)issues.push('Test targets or input windows are incomplete or different.')
    if(metric&&other&&(metric.n!==one.length||other.n!==two.length))issues.push('Score counts do not match test case counts.')
    return {diffs,issues,other,paired,left:one.length,right:two.length,ok:!issues.length}
  }
  return {validate,decode,key,settings,timing,compare,equal,probabilities}
})()
if(typeof module!=='undefined')module.exports=PredictionData

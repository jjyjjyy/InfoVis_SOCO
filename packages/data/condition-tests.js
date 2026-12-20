const ConditionTests=(()=>{
  const Q=typeof module==='undefined'?BehaviorQuestions:require('./questions')
  const cache=new WeakMap()
  const exactLimit=65536,draws=9999
  const sum=list=>list.reduce((a,b)=>a+b,0)
  function generator(){
    let x=1729
    return ()=>{
      x^=x<<13
      x^=x>>>17
      x^=x<<5
      return (x>>>0)/4294967296
    }
  }
  function permutation(a,b,paired){
    const n=a.length,m=b.length
    if(n<2||m<2||paired&&n!==m)return null
    const random=generator()
    const delta=sum(b)/m-sum(a)/n
    const threshold=Math.abs(delta)-1e-12*Math.max(1,Math.abs(delta))
    let hits=0,total=0,exact
    if(paired){
      const d=a.map((v,i)=>b[i]-v)
      exact=2**n<=exactLimit
      total=exact?2**n:draws
      for(let i=0;i<total;i++){
        let v=0
        for(let j=0;j<n;j++)v+=(exact?i&(1<<j):random()<.5)?d[j]:-d[j]
        if(Math.abs(v/n)>=threshold)hits++
      }
    }else{
      const values=a.concat(b),size=n+m,k=Math.min(n,m),all=sum(values)
      let count=1
      for(let i=1;i<=k&&count<=exactLimit;i++)count=count*(size-k+i)/i
      exact=count<=exactLimit
      total=exact?count:draws
      const indices=Array.from({length:k},(_,i)=>i)
      for(let t=0;t<total;t++){
        let v=0
        for(let i=0;i<k;i++){
          if(exact)v+=values[indices[i]]
          else{
            const j=i+Math.floor(random()*(size-i))
            const tmp=values[j]
            values[j]=values[i]
            values[i]=tmp
            v+=tmp
          }
        }
        if(Math.abs(v/k-(all-v)/(size-k))>=threshold)hits++
        if(exact&&t+1<total){
          let i=k-1
          while(indices[i]===size-k+i)i--
          indices[i]++
          for(let j=i+1;j<k;j++)indices[j]=indices[j-1]+1
        }
      }
    }
    return {delta,p:exact?hits/total:(hits+1)/(total+1),exact,total}
  }
  function holm(rows){
    const valid=rows.filter(r=>r.p!=null).sort((a,b)=>a.p-b.p)
    let last=0
    for(const [i,r] of valid.entries()){
      last=Math.min(1,Math.max(last,(rows.length-i)*r.p))
      r.adjusted=last
    }
  }
  function units(group,byId,key){
    const map=new Map()
    let missing=0
    for(const row of group.rows){
      const id=byId?row.group:row.rec
      if(!id){missing++;continue}
      if(!map.has(id))map.set(id,[])
      map.get(id).push(row)
    }
    const points=new Map()
    for(const [id,rows] of map){
      const g=Q.summarize(rows)
      if(Number.isFinite(g[key]))points.set(id,{id,value:g[key],row:rows.find(w=>w.hit)||rows[0],seconds:g.exposure})
    }
    return {ids:[...map.keys()],points,missing}
  }
  function sample(method,key,byId,pairedOnly){
    const groups=method.groups.map(g=>units(g,byId,key))
    const missing=groups.reduce((s,g)=>s+g.missing,0)
    const union=new Set(groups.flatMap(g=>g.ids))
    const repeated=union.size>0&&groups.every(g=>g.ids.length===union.size)
    const paired=pairedOnly||repeated
    const complete=paired?[...union].filter(id=>groups.every(g=>g.points.has(id))):[]
    const columns=groups.map(g=>{
      const points=paired?complete.map(id=>g.points.get(id)):[...g.points.values()]
      const values=points.map(p=>p.value)
      return {points,values,ids:g.ids,members:new Set(g.ids),mean:points.length?sum(values)/points.length:null,
        excluded:(paired?union.size:g.ids.length)-points.length,missing:g.missing}
    })
    return {method,columns,paired,missing,excluded:paired?union.size-complete.length:sum(columns.map(c=>c.excluded))}
  }
  function compare(sample,i,j,pairedOnly){
    const [a,b]=[sample.columns[i],sample.columns[j]]
    const x=a.values,y=b.values
    const shared=a.ids.filter(id=>b.members.has(id)).length
    const paired=sample.paired||shared>0&&shared===a.ids.length&&shared===b.ids.length
    const counts={paired,n1:x.length,n2:y.length,excluded:sample.paired?sample.excluded:a.excluded+b.excluded}
    if(a.missing||b.missing)return {...counts,reason:'Missing unit IDs'}
    if(!pairedOnly&&shared&&!paired)return {...counts,paired:null,reason:'Partial pairing. Choose paired units or revise the IDs.'}
    const byId=paired?new Map(b.points.map(p=>[p.id,p.value])):null
    const right=paired?a.points.map(p=>byId.get(p.id)):y
    if(paired&&(x.length!==y.length||right.some(v=>!Number.isFinite(v)))){
      return {...counts,paired:null,reason:'Incomplete measures. Choose paired units.'}
    }
    const test=permutation(x,right,paired)
    return test?{...counts,...test}:{...counts,reason:paired?'Need 2 complete pairs':'Need 2 independent units per condition'}
  }
  function run(data,key,pairedOnly=false){
    let memo=cache.get(data)
    if(!memo){memo=new Map();cache.set(data,memo)}
    const id=key+'/'+pairedOnly
    if(memo.has(id))return memo.get(id)
    const byId=Q.usesUnitIds(data)
    const samples=new Map(),rows=[]
    for(const method of data.methods.filter(m=>m.active)){
      const group=sample(method,key,byId,pairedOnly)
      samples.set(method.id,group)
      for(let i=0;i<group.columns.length;i++)for(let j=i+1;j<group.columns.length;j++){
        rows.push({method,from:i,to:j,...compare(group,i,j,pairedOnly)})
      }
    }
    rows.sort((a,b)=>a.from-b.from||a.to-b.to)
    holm(rows)
    const result={rows,byId,samples}
    memo.set(id,result)
    return result
  }
  function view(data,key,contrast,aggregation='unit_mean'){
    const out=Q.outcomes(data,key,contrast)
    out.aggregation=aggregation
    if(aggregation==='pooled_time')return out
    const tests=run(data,key,aggregation==='paired_group_mean')
    const rows=out.rows.map(r=>{
      if(!r.method.active)return r
      const sample=tests.samples.get(r.method.id)
      const columns=out.sides.map(i=>sample.columns[i])
      const values=columns.map(c=>c.mean)
      const delta=out.pair&&values.every(Number.isFinite)?values[1]-values[0]:null
      return {...r,values,delta,sample,columns}
    })
    return {...out,rows,tests,paired:aggregation==='paired_group_mean'}
  }
  return {run,view,permutation,holm}
})()
if(typeof module!=='undefined')module.exports=ConditionTests

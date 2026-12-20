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
    let missing=false
    for(const row of group.rows){
      const id=byId?row.group:row.rec
      if(!id){missing=true;continue}
      if(!map.has(id))map.set(id,[])
      map.get(id).push(row)
    }
    for(const [id,rows] of map)map.set(id,Q.summarize(rows)[key])
    return {map,missing}
  }
  function compare(left,right,pairedOnly){
    if(left.missing||right.missing)return {reason:'Missing unit IDs'}
    const a=left.map,b=right.map
    if(!a.size||!b.size)return {reason:'No shared observations'}
    const same=[...a.keys()].filter(id=>b.has(id))
    const paired=pairedOnly||same.length>0
    if(!pairedOnly&&paired&&(same.length!==a.size||same.length!==b.size))return {reason:'Partial pairing. Choose paired units or revise the IDs.'}
    const complete=same.filter(id=>Number.isFinite(a.get(id))&&Number.isFinite(b.get(id)))
    const values=map=>paired?complete.map(id=>map.get(id)):[...map.values()].filter(Number.isFinite)
    const x=values(a),y=values(b)
    const counts={paired,n1:x.length,n2:y.length,excluded:paired?a.size+b.size-same.length-x.length:a.size+b.size-x.length-y.length}
    const test=permutation(x,y,paired)
    return test?{...counts,...test}:{...counts,reason:paired?'Need 2 complete pairs':'Need 2 independent units per condition'}
  }
  function run(data,key,pairedOnly=false){
    let memo=cache.get(data)
    if(!memo){memo=new Map();cache.set(data,memo)}
    const id=key+'/'+pairedOnly
    if(memo.has(id))return memo.get(id)
    const active=data.methods.filter(m=>m.active)
    const byId=Q.usesUnitIds(data)
    const rows=[]
    for(const method of active){
      const groups=method.groups.map(g=>units(g,byId,key))
      for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
        rows.push({method,from:i,to:j,...compare(groups[i],groups[j],pairedOnly)})
      }
    }
    rows.sort((a,b)=>a.from-b.from||a.to-b.to)
    holm(rows)
    const result={rows,byId}
    memo.set(id,result)
    return result
  }
  return {run,permutation,holm}
})()
if(typeof module!=='undefined')module.exports=ConditionTests

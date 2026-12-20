function profileByState(rows,methods,feature){
  return methods.map(m=>{
    const stats=new Map()
    for(const row of rows){
      const code=row.states[m.run_id]
      if(code==null||!Number.isFinite(row.features[feature]))continue
      const entry=stats.get(code)||{code,n:0,sum:0,ids:[]}
      entry.n++
      entry.sum+=row.features[feature]
      entry.ids.push(row.id)
      stats.set(code,entry)
    }
    return [...stats.values()].sort((a,b)=>a.code-b.code).map(o=>({...o,mean:o.sum/o.n}))
  })
}

function checkProfile(rows,methods,feature,groups){
  return methods.every((method,i)=>{
    const included=new Map()
    for(const row of rows){
      if(row.states[method.run_id]!=null&&Number.isFinite(row.features[feature]))included.set(row.id,row)
    }
    const codes=new Set()
    for(const g of groups[i]){
      if(codes.has(g.code)||!g.n||g.ids.length!==g.n)return false
      codes.add(g.code)
      let sum=0
      for(const id of g.ids){
        const row=included.get(id)
        if(!row||row.states[method.run_id]!==g.code)return false
        sum+=row.features[feature]
        included.delete(id)
      }
      if(!Number.isFinite(g.mean)||Math.abs(sum/g.n-g.mean)>=1e-6)return false
    }
    return !included.size
  })
}

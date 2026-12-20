function occupancy(rows,n,position,methods,codes){
  const grids=methods.map(()=>Array.from({length:n*n},()=>[]))
  let missing=0
  for(const r of rows){
    const p=position(r.id)
    if(!p||p.some(x=>!Number.isFinite(x)||x<0||x>1)){missing++;continue}
    const [x,y]=p.map(x=>Math.min(n-1,Math.floor(x*n)))
    methods.forEach((m,i)=>{
      if(codes?.[i]==null||r.states[m.run_id]===codes[i])grids[i][y*n+x].push(r.id)
    })
  }
  return {grids,missing}
}

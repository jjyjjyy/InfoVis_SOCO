const Stats = (() => {
  const mean = values => values.length ? values.reduce((s,n)=>s+n,0)/values.length : null

  function describe(values) {
    const n=values.length
    const avg=mean(values)
    const ordered=values.slice().sort((a,b)=>a-b)
    const median=n ? (ordered[Math.floor((n-1)/2)]+ordered[Math.floor(n/2)])/2 : null
    const sd=n>1 ? Math.sqrt(values.reduce((s,v)=>s+(v-avg)**2,0)/(n-1)) : null
    return {n,mean:avg,median,sd}
  }

  function paired(pairs) {
    const complete=pairs.filter(p=>p.a!=null && p.b!=null)
    const deltas=complete.map(p=>p.b-p.a)
    const stats=describe(deltas)
    let p=null
    if (deltas.length>=2&&deltas.length<=16) {
      const observed=Math.abs(stats.mean*deltas.length)
      let extremes=0
      for (let mask=0;mask<2**deltas.length;mask++) {
        const sum=deltas.reduce((v,d,i)=>v+(mask & (1<<i) ? d : -d),0)
        if (Math.abs(sum)>=observed-1e-10) extremes++
      }
      p=extremes/(2**deltas.length)
    }
    return {...stats,a:mean(complete.map(row=>row.a)),b:mean(complete.map(row=>row.b)),p}
  }

  function scale(rows) {
    const sd = key => describe(rows.map(row=>row[key]).filter(Number.isFinite)).sd || 1
    return {x:sd('x'),y:sd('y')}
  }

  const distance = (a,b,scales) => Math.hypot((a.x-b.x)/scales.x,(a.y-b.y)/scales.y)
  const center = rows => ({x:mean(rows.map(r=>r.x)), y:mean(rows.map(r=>r.y))})

  function overlap(a,b) {
    if (!a.length || !b.length) return null
    return a.reduce((s,bin,i)=>s+Math.min(bin,b[i]),0)*100
  }

  function quantileGrid(rows,size) {
    const partition=key=>{
      const values=rows.map(r=>r[key]).filter(Number.isFinite).sort((a,b)=>a-b)
      const cuts=Array.from({length:size-1},(_,i)=>values[Math.floor((i+1)*values.length/size)])
      return v=>{
        let i=0
        while(i<cuts.length&&v>=cuts[i])i++
        return i
      }
    }
    const x=partition('x'),y=partition('y')
    return {size,bin:r=>size*y(r.y)+x(r.x)}
  }

  function density(rows,grid) {
    if (!rows.length) return []
    const bins=Array(grid.size**2).fill(0)
    for (const row of rows)bins[grid.bin(row)]++
    return bins.map(n=>n/rows.length)
  }
  return {mean,describe,paired,scale,distance,center,overlap,quantileGrid,density}
})()

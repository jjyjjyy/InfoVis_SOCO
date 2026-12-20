({
  calculate(ctx,api){
    const results=ctx.runs.map((_,side)=>api.details(ctx,side))
    const order=api.detailOrder(ctx)
    for(const r of results){
      r.axisCodes=order
      r.groups.sort((a,b)=>order.indexOf(a.code)-order.indexOf(b.code))
    }
    return results
  }
})

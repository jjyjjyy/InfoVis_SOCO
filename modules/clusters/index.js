({
  calculate(ctx,api){
    return ctx.runs.map((_,side)=>({groups:ctx.names.map((_,code)=>ctx.rows.filter(r=>r.labels[side]===code))}))
  }
})

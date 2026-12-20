({
  calculate(ctx,api){
    return ctx.runs.map((_,side)=>api.matrix(ctx,side))
  }
})

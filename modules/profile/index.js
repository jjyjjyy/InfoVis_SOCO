export default {
  render(host,ctx){
    const f=ctx.data.features.find(f=>f.feature_id===ctx.session.settings.feature)||ctx.data.features[0]
    const summarize=rows=>profileByState(rows,ctx.methods,f.feature_id)
    const full=ctx.scope.compareFull?summarize(ctx.data.query({ids:null})):null
    drawProfile(host,ctx,f,summarize(ctx.data.query()),full)
  }
}

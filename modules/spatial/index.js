export default {
  render(host,ctx){
    const {grid}=ctx.session.settings
    const rows=ctx.data.query({ep:ctx.time.ep})
    const full=ctx.scope.compareFull?ctx.data.query({ep:ctx.time.ep,ids:null}):null
    const first=(full||rows)[0]
    if(!first){host.textContent='No windows in this recording. Choose a recording in the sample.';return}
    const draw=()=>drawArena(host,ctx,rows,[6,10,14].includes(grid)?grid:10,full)
    if(ctx.data.hasPositionColumns||ctx.data.position(first.id)){draw();return}
    host.textContent='Loading pose coordinates...'
    ctx.events.subscribe('pose',()=>{
      if(ctx.data.position(first.id))draw()
      else host.textContent='No pose coordinates available for this clip.'
    })
  }
}

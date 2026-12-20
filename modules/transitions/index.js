export default {
  render(host,ctx){
    const source=ctx.transition?.source
    const methods=source===1?ctx.methods.slice().reverse():ctx.methods
    const edges=source==null?ctx.scope.edges:ctx.selection.edges
    const groups=transitions(ctx.data.query(),methods.map(m=>m.run_id),edges)
    drawChanges(host,{...ctx,methods},groups)
    const highlight=id=>{
      host.querySelector('[aria-current]')?.removeAttribute('aria-current')
      host.querySelector('[data-moment="'+id+'"]')?.setAttribute('aria-current','true')
    }
    highlight(ctx.time.id)
    ctx.events.subscribe('time',()=>highlight(ctx.time.id))
  }
}

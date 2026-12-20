const ClusterProjection=(()=>{
  const bounds=new WeakMap()
  const available=ctx=>LayerMode.active(ctx)?ctx.layerMode.keys.every(key=>Demo.layers[key].tsne):!!Demo.layers[ctx.layer].tsne
  const active=ctx=>ctx.projection==='tsne'&&available(ctx)
  function extent(layer){
    const source=Demo.layers[layer]
    if(!bounds.has(source)){
      const x=[],y=[]
      for(const w of Demo.data){
        const items=layer==='individual'?w.mice:layer==='pair'?w.pairs:w.groups||[w.group]
        for(const point of items)if(point?.tsne){
          x.push(point.tsne[0])
          y.push(point.tsne[1])
        }
      }
      bounds.set(source,{x:StudyProject.extent(x),y:StudyProject.extent(y)})
    }
    return bounds.get(source)
  }
  function chart(ctx){
    if(active(ctx))return {key:'tsne',axes:['t-SNE 1','t-SNE 2'],base:extent(ctx.layer),point:r=>r.tsne}
    const {axes,x,y,coords}=Demo.layers[ctx.layer]
    return {key:'clusters',axes,base:{x,y},point:r=>[r[coords?.x||'x'],r[coords?.y||'y']]}
  }
  function central(ctx){
    const {point,base}=chart(ctx)
    const values=[[],[]]
    for(const row of ctx.available)for(const side of ctx.runs.keys()){
      const xy=point(ObservationWindows.side(row,side))
      if(xy?.every(Number.isFinite)){
        values[0].push(xy[0])
        values[1].push(xy[1])
      }
    }
    const range=(list,full)=>{
      list.sort((a,b)=>a-b)
      const lo=Math.min(0,list[Math.floor(list.length*.005)]),hi=Math.max(0,list[Math.floor(list.length*.995)])
      if(!(lo<hi))return full
      const pad=(hi-lo)*.025
      return [lo<0?lo-pad:lo,hi+pad]
    }
    return {x:range(values[0],base.x),y:range(values[1],base.y)}
  }
  function menu(ctx){
    const enabled=available(ctx)
    const hint=enabled?'Show the same observations by measurements or by their t-SNE positions.':
      'Add tsne_x and tsne_y for every observation in the visible layers.'
    const selected=active(ctx)
    return `<div id="cluster-projection" role="group" class="mode-picker" aria-label="Projection" title="${hint}">
      <button data-projection="measures" aria-pressed="${!selected}">Measurements</button>
      <button data-projection="tsne" aria-pressed="${selected}" ${enabled?'':'disabled'}>t-SNE</button>
    </div>`
  }
  return {available,active,chart,central,menu}
})()

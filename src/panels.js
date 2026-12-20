const Panels=(()=>{
  const titles={main:'Analysis',review:SocoViews.clips?'Clip replay':'Video & skeleton',report:'Results',
    clusters:'Cluster results',details:'Cluster information',relationships:'Cluster relationships',analysis:'Analysis',rows:'Source rows'}
  const modes={highlight:'Highlight',filter:'Filter',independent:'Independent',pin:'Pinned'}
  const menus={highlight:'Highlight selected times on the full sample',filter:'Recalculate this panel for the selection',
    independent:'Ignore shared sample and selection',pin:'Freeze the current times, subject and analysis'}
  const contexts=new Map()
  const title=(id,l)=>titles[l.extras[id]?.kind||id]
  function pin(c){
    c.pinned=Array.from(state.selection?.size?state.selection:state.scope??state.rows.map(r=>r.id))
    const edges=state.selectedEdges??state.edgeScope
    if(c.kind==='relationships'&&edges)c.pinnedEdges=Array.from(edges).filter(i=>!state.selection||state.selection.has(i)&&state.selection.has(i+1))
    c.layer=c.layer??state.layer
    c.method=c.method??state.runs[0]
    if(c.kind==='clusters')c.projection??=ClusterProjection.active(state)?'tsne':'measures'
    c.mouse=state.mouse
    c.pairIndex=state.pairIndex
  }
  function model(id,c){
    const layer=c.layer||state.layer
    const names=layers[layer].names,view=c.kind
    const chart=c.chart??'mean'
    const query={...initialQuery(layer),metric:Object.hasOwn(Summary.measures[layer],c.metric)?c.metric:'x',chart}
    const code=c.code!=null&&c.code<names.length?c.code:null
    if(code!=null){query.codes=[code];query.contrast=[code]}
    const independent=c.mode==='independent',pinned=c.mode==='pin'
    const preferred=c.method??state.runs[0]
    const method=Demo.common&&!layers[layer].methods.includes(preferred)?layers[layer].methods[0]:preferred
    const mouse=c.mouse??state.mouse,pairIndex=c.pairIndex??state.pairIndex
    const rows=Compare.pairRows(Demo.data,{layer,mouse,pairIndex,runs:[method]})
    const available=Demo.common?rows.filter(r=>!r.missing&&(state.recording==null||r.ep===state.recording)):rows
    const scope=pinned?new Set(c.pinned):independent?null:c.mode==='filter'&&state.selection?state.selection:state.scope
    const selection=pinned||independent?null:state.selection
    const detailBase=view==='details'&&!pinned&&!independent?state.detailBase:null
    const ctx={panel:id,detailBase,pinned,layer,mouse,pairIndex,view,query,relation:c.relation||'similarity',runs:[method],
      edgeScope:pinned?(c.pinnedEdges?new Set(c.pinnedEdges):null):independent?null:
        c.mode==='filter'&&state.selectedEdges?state.selectedEdges:state.edgeScope,
      crossLayer:state.crossLayer,crossIndex:state.crossIndex,gridSize:state.gridSize,
      available,rows:scope?available.filter(r=>scope.has(r.id)):available,names,colors:Charts.palette(layer+(Demo.real?'-recorded':'')),
      all:rows,scales:Stats.scale(rows),domains:{x:layers[layer].x,y:layers[layer].y},
      hidden:new Set(code==null?[]:names.map((_,i)=>i).filter(i=>i!==code)),
      active:rows[state.active.id],points:[],selection,scope,pick:null}
    if(Demo.common){
      ctx.groupIndex=state.groupIndex
      ctx.crossKeys=Compare.layerKeys.filter(k=>layers[k].methods.includes(method))
      if(ctx.relation==='cross'&&ctx.crossKeys.length<2||!layers[layer].numeric&&['similarity','distance'].includes(ctx.relation))ctx.relation='next'
    }
    if(view==='clusters')ctx.projection=c.projection??(ClusterProjection.active(state)?'tsne':'measures')
    if(view!=='rows')ctx.results=Analysis.calculate(ctx)
    return ctx
  }
  function picker(key,options,value,hint) {
    const unavailable=v=>key==='layer'&&v&&!Compare.hasLayer(v)||key==='relation'&&v==='cross'&&!Compare.canCross
    return `<label><span>${hint}</span><select aria-label="${hint}" data-local="${key}">${Object.entries(options).map(([v,n])=>
      `<option value="${v}" ${String(value??'')===v?'selected':''} ${unavailable(v)?'disabled':''}>${n}</option>`).join('')}</select></label>`
  }
  function controls(c,ctx) {
    const matrix=ctx.view==='relationships'
    const runs=Demo.common?layers[ctx.layer].methods:methods.map((_,i)=>i)
    const codes=Demo.common?StudySource.codes(ctx.layer,ctx.runs[0]):ctx.names.map((_,i)=>i)
    const fields=[
      picker('layer',{'':'Follow layer',individual:'Individual',pair:'Pair',group:'Group'},c.layer,'Layer'),
      picker('method',{'':'Follow A',...Object.fromEntries(runs.map(i=>[i,methods[i][0]]))},c.method==null?null:ctx.runs[0],'Analysis')]
    if(!matrix)fields.push(picker('code',{'':'All states',...Object.fromEntries(codes.map(i=>[i,ctx.names[i]]))},c.code,'State'))
    if(ctx.view==='clusters'&&ClusterProjection.available(ctx))fields.push(picker('projection',{'':'Follow view',measures:'Measurements',tsne:'t-SNE'},c.projection,'Projection'))
    if(matrix)fields.push(picker('relation',Object.fromEntries(Object.entries(Summary.relations).filter(([k])=>k!=='method')),ctx.relation,'Matrix'))
    if(ctx.view==='details')fields.push(picker('metric',Summary.axes(ctx),ctx.query.metric,'Measure'),
      picker('chart',{mean:'Means',median:'Medians',hist:'Distribution',points:'Data points'},ctx.query.chart,'Show'))
    return fields.join('')
  }
  function table(c,ctx) {
    const keys=state.view==='details'?Summary.ordered(ctx.layer,state.query.metric):['x','y']
    const all=ctx.rows.filter(r=>!ctx.hidden.has(r.labels[0]))
    const rows=ctx.selection?[...all.filter(r=>ctx.selection.has(r.id)),...all.filter(r=>!ctx.selection.has(r.id))]:all
    const pages=Math.max(1,Math.ceil(rows.length/30))
    const page=Math.max(0,Math.min(c.page||0,pages-1))
    const buttons=`<div class="row-nav"><button data-page="-1" ${page?'':'disabled'}>Previous</button><span>${page+1} / ${pages}</span><button data-page="1" ${page+1===pages?'disabled':''}>Next</button></div>`
    return buttons+`<table><thead><tr><th>Time</th><th>State</th>${keys.map(k=>`<th>${Summary.measures[ctx.layer][k]}</th>`).join('')}</tr></thead><tbody>`+
      rows.slice(30*page,30*(page+1)).map(r=>`<tr class="${ctx.selection?.has(r.id)?'marked':''}"><td><button data-id="${r.id}">R${r.ep+1} | ${r.a??r.i*step} s</button></td>
        <td>${Summary.dot(ctx.colors[r.labels[0]])} ${ctx.names[r.labels[0]]}</td>${keys.map(k=>`<td>${Summary.fmt(r[k],3)}</td>`).join('')}</tr>`).join('')+'</tbody></table>'
  }
  function setup(id,node,getConfig,changed){
    node.innerHTML='<div class="extra-tools"></div><div class="extra-sample"></div><div class="plot-tools" hidden></div><div class="chart"></div><div class="extra-table"></div>'
    const graph=node.querySelector('.chart')
    const selectRows=(ids,multiple,key,shift)=>{
      const d=contexts.get(id)
      const {ctx}=d
      const transition=ctx.view==='relationships'&&ctx.relation==='next'
      const local=['independent','pin'].includes(getConfig().mode)
      if(state.view==='details'&&!local)return selectDetail(ctx,ids,key,0,shift,multiple)
      if(!ids.length)return
      if(local){
        d.ctx.selection=transition?Links.windows(ids):new Set(ids)
        d.ctx.pick=key
        paint(id,node)
        return
      }
      if(transition){
        const side=state.runs.indexOf(ctx.runs[0])
        if(side!==-1&&state.view==='relationships'&&state.relation==='next'&&state.layer===ctx.layer&&
          getConfig().mode==='highlight'&&key?.startsWith('cell-')&&!RelationView.conditional(state,side)){
          return Review.selectCell(side,key.slice(5),shift)
        }
        return Review.panelTransitions(ids)
      }
      select(ids,null,0,titles[getConfig().kind])
    }
    const range=domains=>{
      const d=contexts.get(id)
      if(!d?.plot)return
      Navigation.set(d.ctx,d.plot,domains)
      paint(id,node)
    }
    const view=()=>contexts.get(id)?.plot
    node.plotControls=Navigation.controls(node.querySelector('.plot-tools'),view,range)
    chartNavigation(graph,view,range,selectRows,node.plotControls)
    node.onchange=e=>{
      const c=getConfig(),key=e.target.dataset.local
      if(!key||e.target.selectedOptions[0]?.disabled)return
      c[key]=['method','code'].includes(key)&&e.target.value!==''?+e.target.value:e.target.value||null
      if(key==='layer') c.code=null
      c.page=0
      changed()
    }
    node.onclick=e=>{
      const v=e.target.dataset
      if(v.page){
        getConfig().page=(getConfig().page||0)+Number(v.page)
        changed()
      }
      if(v.id)selectRows([+v.id])
    }
  }
  function paint(id,node){
    const d=contexts.get(id)
    if(!d)return
    const {ctx,c}=d
    const rows=c.kind==='rows',chart=node.querySelector('.chart')
    chart.hidden=rows
    const tableEl=node.querySelector('.extra-table')
    tableEl.hidden=!rows
    if(rows)tableEl.innerHTML=table(c,ctx)
    else {
      d.plot=Charts.render(chart,ctx,0)
      node.plotControls.sync()
    }
  }
  function render(id,c,node){
    const ctx=model(id,c)
    const previous=contexts.get(id)?.ctx
    if(previous&&previous.layer===ctx.layer&&previous.view===ctx.view){
      ctx.domains=previous.domains
      ctx.tsneRange=previous.tsneRange
      ctx.viewRange=previous.viewRange
    }
    contexts.set(id,{ctx,c})
    const count=ctx.view==='details'?ctx.results[0].items.length:
      ctx.rows.filter(r=>!ctx.hidden.has(r.labels[0])).length
    const focus=Demo.common?Demo.entityNames(ctx.layer)[StudySource.index(ctx,ctx.layer)]:ctx.layer==='individual'?subjectName(ctx.mouse):ctx.layer==='pair'?pairs[ctx.pairIndex].map(subjectName).join(' + '):'Group'
    node.querySelector('.extra-tools').innerHTML=controls(c,ctx)
    const unit=ctx.view==='relationships'&&ctx.relation==='next'?
      ctx.results[0].cells.reduce((n,row)=>n+row[0].total,0).toLocaleString('en-US')+' transitions':count.toLocaleString('en-US')+(count===1?' window':' windows')
    node.querySelector('.extra-sample').textContent=`${methods[ctx.runs[0]][0]} | ${focus} | ${unit}`
    paint(id,node)
  }
  return {title,titles,modes,menus,pin,render,setup,paint,contexts}
})()

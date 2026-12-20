const Inspect = (() => {
  function open(ctx,jump) {
    const body=document.getElementById('rows-body')
    const modal=document.getElementById('rows')
    const columns=LayerView.active()?LayerView.current():null
    const details=ctx.view==='details'
    const keys=details?Summary.ordered(ctx.layer,ctx.query.metric):['x','y']
    const relational=ctx.view==='relationships'
    const transitions=relational&&ctx.relation==='next'
    const cross=relational&&ctx.relation==='cross'
    const focused=transitions?ctx.selectedEdges:null
    const matching=details?new Set(ctx.results.flatMap(result=>result.items.map(v=>v.id))):null
    let page=0
    const rows=transitions?ctx.results[0].cells.flat().flatMap(c=>c.items).sort((a,b)=>a.id-b.id):
      details ?
      ctx.rows.filter(r=>matching.has(r.id)) : ctx.rows
    const selected=transitions?focused|| (ctx.selection?new Set(rows.filter(r=>ctx.selection.has(r.id)&&ctx.selection.has(Links.next(r.id))).map(r=>r.id)):null):ctx.selection
    let mode=selected?'selected':'all'
    function render() {
      const list=rows.filter(r=>mode==='all'||selected.has(r.id))
      const times=Analysis.times(list)
      const total=transitions?`${list.length} transitions | change at the middle of each interval`:`${list.length} observations | ${times.length} windows`
      const note=columns?'Measurements for the focused layer':details&&ctx.runs.length>1?'Matches in either model':''
      const labels=columns?columns.map(LayerView.title):ctx.runs.map(i=>Demo.methods[i][0])
      const header=['Recording','Time (s)',columns?'Focus':'Subject',...(transitions?['Change at (s)']:keys.map(k=>Summary.measures[ctx.layer][k])),...labels]
      body.innerHTML=`<div class="sheet-tools"><b>${total}</b>
        ${selected?Summary.menu('list-scope','Times',{selected:'Selected',all:'Full query'},mode):''}</div>
        ${note?'<p>'+note+'</p>':''}
        <div class="sheet-tools"><button class="light" data-page="-1" ${page?'':'disabled'}>Previous</button>
        <span>Page ${page+1} of ${Math.max(1,Math.ceil(list.length/100))}</span><button class="light" data-page="1" ${(page+1)*100>=list.length?'disabled':''}>Next</button></div>
        <div class="table-wrap"><table><thead><tr>${header.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${list.slice(page*100,(page+1)*100).map(row=>{
          const id=ctx.layer==='individual' ? row.mouse??ctx.mouse : null
          const subject=Demo.common?Demo.entityNames(ctx.layer)[StudySource.index(ctx,ctx.layer)]:id!=null ? Demo.real?subjectName(id):`mice[${id}] | Rank ${Demo.rank(row.ep,id)}`:ctx.layer==='group'?'Group':Demo.pairs[ctx.pairIndex].map(subjectName).join(' + ')
          const metrics=transitions?[row.b??(row.i+1)*Demo.step]:keys.map(k=>Summary.fmt(row[k],3))
          const states=(columns||ctx.runs.map(()=>ctx)).map((pane,i)=>{
            const side=columns?0:i,run=pane.runs[side]
            const subject=pane.layer==='individual'&&!columns?id:pane.mouse
            const obs=Compare.sample(Demo.data[row.id],pane.layer,subject,pane.pairIndex,pane.groupIndex)
            const start=pane.names[obs?.states[run]]||'-'
            if(transitions)return start+' -> '+(pane.names[pane.all[Links.next(row.id)]?.labels[side]]??'-')
            if(!cross)return start
            const {target,index}=pane.results[side]
            const name=Demo.layers[target].names[ObservationWindows.sample(Demo.data[row.id],target,index)?.states[run]]||'-'
            return start+' x '+name
          })
          const values=[Demo.real?Demo.recordings[row.ep].name:row.ep+1,`<button class="light" data-time="${row.id}" data-mouse="${id??''}">${row.a??row.i*Demo.step}-${(transitions?ctx.all[Links.next(row.id)]?.b:row.b)??(row.i+(transitions?2:1))*Demo.step}</button>`,subject,
            ...metrics,...states]
          return `<tr>${values.map(value=>`<td>${value}</td>`).join('')}</tr>`
        }).join('')}</tbody></table></div>`
    }
    body.onchange=e=>{
      page=0
      if (e.target.id==='list-scope') mode=e.target.value
      render()
    }
    body.onclick=e=>{
      if(e.target.dataset.page){page+=+e.target.dataset.page;return render()}
      const button=e.target.closest('[data-time]')
      if (!button) return
      modal.close()
      if(transitions)return Review.inspect(+button.dataset.time)
      jump(+button.dataset.time,button.dataset.mouse===''?null:+button.dataset.mouse)
    }
    render()
    modal.showModal()
  }

  return {open}
})()

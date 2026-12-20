const CustomResults=(()=>{
  const {h,fmt,pct,csv,download}=StudyUI
  function render(root,result,widgets,signal,linked){
    const schema=AnalysisFiles.schema(result.type)
    const clips=new Map((result.clips||[]).map(c=>[c.clip_id,c]))
    const fields=Object.entries(schema.fields)
    const columns=fields.map(([k])=>k)
    if(clips.size)columns.push('clip_id')
    const {rows,analysis_id}=result
    const pageSize=50
    root.innerHTML=`<div class="saved-context"><span>${h(result.model||result.run_id)} / ${h(result.layer)} / ${rows.length} rows</span>${ResultDetails.render(result)}</div>
      <div class="saved-summary"></div>
      <div class="result-scroll"><table><thead><tr>${fields.map(([k,f])=>'<th>'+h(f.label||k)+(f.unit?' ('+h(f.unit)+')':'')+'</th>').join('')}${clips.size?'<th>Clip</th>':''}</tr></thead><tbody></tbody></table></div>
      <div class="clip-line" ${rows.length>pageSize?'':'hidden'}><button class="light" data-prev>Prev</button><span></span><button class="light" data-next>Next</button></div>
      <p class="result-note" role="status">${h(result.note)}</p>
      <div class="saved-downloads"><button class="light" data-csv>CSV</button><button class="light" data-json>Result JSON</button></div>`
    const one=q=>root.querySelector(q)
    let page=0,links=[],active
    const replay=(id,play=false)=>{
      const clip=clips.get(id)
      if(!clip||!linked(result,clip,play)){
        one('[role=status]').textContent='No recording or subject for this clip.'
        return false
      }
      return true
    }
    const tick=()=>{
      if(signal.aborted)return
      const rec=SocoSDK.store.metadata.recordings[state.ep]?.recording_id
      const next=links.find(({clip:c})=>c.recording_id===rec&&state.time>=c.start_s&&state.time<c.end_s)
      if(next!==active){
        active?.node.removeAttribute('aria-current')
        active=next
        active?.node.setAttribute('aria-current','true')
      }
    }
    function draw(){
      const start=page*pageSize
      const slice=rows.slice(start,start+pageSize)
      one('tbody').innerHTML=slice.map((r,i)=>{
        const clip=clips.get(r.clip_id)
        const button=clip?'<button class="light" data-row="'+i+'">Play '+h(clip.recording_id)+' / '+clip.start_s+' - '+clip.end_s+' s</button>':'-'
        return '<tr>'+fields.map(([k])=>'<td>'+h(r[k]??'-')+'</td>').join('')+(clips.size?'<td>'+button+'</td>':'')+'</tr>'
      }).join('')
      links=[...one('tbody').querySelectorAll('[data-row]')].map(node=>{
        const id=slice[+node.dataset.row].clip_id
        node.onclick=()=>replay(id,true)
        return {node,clip:clips.get(id)}
      })
      one('.clip-line span').textContent=(start+1)+' - '+(start+slice.length)+' of '+rows.length
      one('[data-prev]').disabled=page===0
      one('[data-next]').disabled=start+slice.length===rows.length
      tick()
    }
    one('[data-prev]').onclick=()=>{page--;draw()}
    one('[data-next]').onclick=()=>{page++;draw()}
    one('[data-json]').onclick=()=>download(analysis_id+'.json',JSON.stringify(result,null,2),'application/json')
    one('[data-csv]').onclick=()=>csv(analysis_id,['analysis_id','run_id',...columns],rows.map(r=>[analysis_id,result.run_id,...columns.map(k=>r[k])]))
    draw()
    widgets.summary?.(one('.saved-summary'),{result,schema,h,fmt,pct,replay,signal})
    return tick
  }
  return {render}
})()

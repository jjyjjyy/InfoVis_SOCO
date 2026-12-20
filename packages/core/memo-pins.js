function memoPins(show,open){
  let queue,threads=[],active=null
  const preview=document.createElement('div')
  preview.id='memo-preview'
  preview.hidden=true
  document.body.append(preview)
  const hide=()=>{preview.hidden=true}
  window.addEventListener('scroll',hide,true)
  function pin(group,chart){
    const b=document.createElement('button')
    b.type='button'
    b.className='memo-pin'
    const stateLabel=group.length===1&&group[0].anchor.kind==='state'?group[0].anchor.label:''
    b.textContent=group.length>1?String(group.length):stateLabel
    if(stateLabel)b.classList.add('memo-state')
    const text=group.map(m=>m.anchor.label+' | '+m.comments[0].text).join('\n').slice(0,360)
    b.setAttribute('aria-label','Open memo | '+text)
    b.classList.toggle('active',group.some(m=>m.id===active))
    const peek=()=>{
      const rect=b.getBoundingClientRect()
      preview.textContent=text
      preview.hidden=false
      preview.style.left=Math.max(8,Math.min(innerWidth-preview.offsetWidth-8,rect.left))+'px'
      preview.style.top=(rect.top>preview.offsetHeight+14?rect.top-preview.offsetHeight-7:rect.bottom+7)+'px'
    }
    b.onpointerenter=b.onfocus=peek
    b.onpointerleave=b.onblur=hide
    b.onpointerdown=b.ondblclick=e=>e.stopPropagation()
    b.onpointermove=e=>{e.stopPropagation();el('tip').hidden=true}
    b.onclick=e=>{
      e.stopPropagation()
      hide()
      if(group.length===1)open(group[0])
      else show(group)
    }
    b.classList.add(chart?'on-chart':'on-panel')
    return b
  }
  function arrange(){
    queue=null
    hide()
    document.querySelectorAll('.workspace .memo-pin').forEach(b=>b.remove())
    const here=threads.filter(MemoAnchors.matches)
    const marks=new Set(here.filter(t=>t.anchor.kind==='analysis_result').map(t=>t.anchor.target))
    for(const node of document.querySelectorAll('[data-result-anchor]'))node.classList.toggle('has-result-memo',marks.has(node.dataset.resultAnchor)||marks.has(node.dataset.previousAnchor))
    if(!here.length)return
    for(const [i,chart] of charts.entries()){
      if(chart.hidden||!chart.clientWidth)continue
      const groups=[]
      for(const t of here){
        const p=MemoAnchors.position(t,i)
        if(!p)continue
        const x=Math.max(30,Math.min(chart.clientWidth-30,p.x+13))
        const y=Math.max(13,Math.min(chart.clientHeight-13,p.y-15))
        const group=groups.find(g=>Math.abs(x-g.x)<49&&Math.abs(y-g.y)<22)
        if(group)group.items.push(t)
        else groups.push({x,y,items:[t]})
      }
      for(const group of groups){
        const b=pin(group.items,true)
        b.style.left=group.x+'px'
        b.style.top=group.y+'px'
        chart.append(b)
      }
    }
    for(const btn of document.querySelectorAll('.tile-head [data-memo-add]')){
      const group=here.filter(t=>t.anchor.panel===btn.dataset.memoAdd)
      if(group.length)btn.before(pin(group,false))
    }
  }
  function schedule(){
    if(!queue)queue=requestAnimationFrame(arrange)
  }
  const watch=new MutationObserver(records=>{
    if(threads.length&&records.some(r=>r.target.classList?.contains('tile-head')||
      r.target.classList?.contains('chart')||r.target.classList?.contains('workspace')||
      r.target.classList?.contains('module-panel'))){
      if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!n.classList.contains('memo-pin'))))schedule()
    }
  })
  watch.observe(document.querySelector('.workspace'),{childList:true,subtree:true})
  const resize=new ResizeObserver(schedule)
  for(const chart of charts)resize.observe(chart)
  return (rows,selected)=>{
    threads=rows.filter(t=>!t.resolved)
    active=selected
    schedule()
  }
}
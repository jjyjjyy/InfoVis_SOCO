const AnalysisTools=(()=>{
  const tools=el('analysis-tools'),start=el('analysis-start'),shop=el('modules')
  const tabs=document.createElement('div')
  tabs.className='dashboard-tabs'
  tabs.setAttribute('role','tablist')
  tabs.setAttribute('aria-label','Analysis views')
  shop.before(tabs)
  const resultCount=type=>window.SavedViews?.list(type).length||0
  const catalog=()=>SocoViews.get('analysis').dashboards(SocoCatalog,resultCount)
  const key=(layout,kind)=>Object.keys(layout.extras).find(id=>layout.extras[id].kind===kind)
  const placeholder=id=>!!SocoCatalog.find(m=>m.id===id)?.placeholder
  function active(layout){
    if(layout.overview)return null
    const id=layout.dashboard||Object.entries(layout.extras).find(([slot])=>!layout.hidden.includes(slot))?.[1].kind
    return SocoModules.installed().some(m=>m.id===id)?id:null
  }
  function open(layout,id,settings){
    if(!SocoModules.installed().some(m=>m.id===id))return false
    delete layout.overview
    layout.dashboard=id
    let slot=key(layout,id)
    if(!slot){
      let n=1
      while(layout.extras['p'+n])n++
      slot='p'+n
      Layout.move(layout,slot,'main','center')
    }
    layout.extras[slot]={kind:id,mode:'highlight',page:0,settings:settings||layout.extras[slot]?.settings||{}}
    Layout.reveal(layout,slot)
    return true
  }
  function render(layout,empty){
    const selected=state.view==='analysis'?active(layout):null
    document.body.classList.toggle('analysis-home',state.view==='analysis'&&(empty||placeholder(selected)))
    start.hidden=!empty
    if(state.view!=='analysis')return
    const installed=new Set(SocoModules.installed().map(m=>m.id))
    tools.querySelector('.analysis-hint').textContent=''
    tabs.replaceChildren()
    function tab(id,title){
      const button=document.createElement('button')
      button.setAttribute('role','tab')
      button.setAttribute('aria-selected',String(id===selected))
      button.setAttribute('aria-controls',id?'analysis-dashboard':'analysis-start')
      button.tabIndex=id===selected?0:-1
      button.textContent=title
      button.dataset.openAnalysis=id||'overview'
      button.onclick=()=>{
        if(id!==selected)Dock.openModule(id)
        tabs.querySelector('[aria-selected=true]')?.focus({preventScroll:true})
      }
      tabs.append(button)
    }
    tab(null,'Overview')
    for(const m of catalog())if(installed.has(m.id))tab(m.id,SocoModules.title(m.id))
    start.replaceChildren()
    if(empty)AnalysisOverview.render(start,catalog(),installed)
  }
  tabs.onkeydown=e=>{
    const items=[...tabs.children],i=items.indexOf(e.target)
    if(i<0)return
    const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:items.length-1}[e.key]
    if(next===undefined)return
    e.preventDefault()
    items[(next+items.length)%items.length].click()
  }
  function place(board,layout,cache,focus,title){
    const selected=active(layout)
    const content=[key(layout,selected)]
    const empty=placeholder(selected)
    board.classList.toggle('placeholder',empty)
    const enlarged=!empty&&focus==='review'
    board.classList.toggle('focused',enlarged)
    board.style.height='auto'
    board.setAttribute('aria-label',selected?SocoModules.title(selected):'Analysis')
    board.querySelectorAll('.divider').forEach(d=>d.hidden=true)
    for(const [id,p] of cache){
      p.item.hidden=!selected||(id==='review'?empty:enlarged||!content.includes(id))
      if(p.item.hidden)continue
      p.item.classList.remove('floating')
      p.item.removeAttribute('style')
      const name=title(id)
      const stamp='dashboard/'+id+'/'+name
      if(stamp===p.heading)continue
      p.heading=stamp
      const caption=document.createElement('strong')
      caption.textContent=name
      p.head.replaceChildren(caption)
      if(id!=='review'&&!empty){
        const memo=document.createElement('button')
        memo.dataset.memoAdd=id
        memo.title='Add memo to '+name
        memo.setAttribute('aria-label',memo.title)
        memo.innerHTML='<svg class="icon"><use href="#memo-icon"/></svg>'
        p.head.append(memo)
      }
    }
  }
  return {render,active,open,place,catalog,placeholder}
})()

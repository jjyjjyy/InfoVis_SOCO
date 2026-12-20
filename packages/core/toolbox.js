;(()=>{
  if(!state.layer)return
  const sections=[
    ['Select',[
      ['pointer','Pointer','V','Click to select a single point.','M5 3l14 10-7 1 4 6-3 1.5-4-6L5 20z'],
      ['box','Box select','B','Drag a box around points to select them.','M8 4H4v4m6-4h4m2 0h4v4M4 10v4m16-4v4M4 16v4h4m2 0h4m2 0h4v-4'],
      ['lasso','Lasso','L','Draw around points and release to select.','M8 17C-1 15 2 5 12 4c12-1 12 13 1 14H8a2.5 2.5 0 1 1 3-2c0 4 2 5 5 5']
    ]],
    ['Navigate',[
      ['pan','Pan','H','Drag to pan, or use the middle mouse button.','M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6c0 5-2 7-6 7h-1c-3 0-4-1-6-4l-3-5c-1-2 1-3 2-2l2 2Z'],
      ['zoom','Zoom','Z','Drag to frame an area or scroll to zoom.','M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6M7 10h6m-3-3v6'],
      ['out','Zoom out','-','Zoom out from the center of the chart.','M5 12h14'],
      ['in','Zoom in','+','Zoom in on the center of the chart.','M5 12h14M12 5v14'],
      ['reset','Fit axes','R','Reset the axes and keep the selection.','M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M8 12h8']
    ]],
    ['Workspace',[
      ['memo','Pin memo','M','Click a mark or chart to add a memo. Esc cancels.','M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-6 4v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2ZM8 9h8m-8 4h5'],
      ['inspect','Inspect rows','I','View the data table. Click a time to replay it.','M3 5h18v14H3zM3 10h18M3 14.5h18M9 5v14'],
      ['add','Add panel','P','Add or reopen a panel in this tab.','M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h7m-3.5-3.5v7']
    ]]
  ]
  const work=document.querySelector('main.page')
  const board=work.querySelector('.workspace')
  const shell=document.createElement('div')
  const rail=document.createElement('aside')
  const tip=document.createElement('div')
  const icon=path=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`
  shell.className='workbench'
  rail.id='toolbox'
  rail.setAttribute('aria-label','Workspace tools')
  rail.innerHTML=`<div class="tools-heading"><strong>Tools</strong><button type="button" id="toggle-tools" aria-controls="tools-list">${icon('M12 6l-6 6 6 6m6-12-6 6 6 6')}</button></div>
    <div id="tools-list"><select id="tools-target" aria-label="Active chart panel" hidden></select></div>`
  tip.id='tool-hint'
  tip.hidden=true
  tip.setAttribute('role','tooltip')
  work.before(shell)
  shell.append(rail,work)
  document.body.append(tip)
  const toggle=el('toggle-tools')
  const target=el('tools-target')
  const buttons=new Map()
  const keys=new Map([['=','in'],['-','out'],['home','reset']])
  const originals={inspect:el('inspect'),add:document.querySelector('.layout-bar [data-cmd=add]')}
  for(const [name,items] of sections){
    const group=document.createElement('div')
    group.className=name==='Workspace'?'tools-group workspace-tools':'tools-group'
    group.setAttribute('role','group')
    group.setAttribute('aria-label',name)
    group.innerHTML=`<div class="tools-caption">${name}</div>`
    for(const [id,label,key,help,path] of items){
      const b=originals[id]||document.createElement('button')
      b.type='button'
      b.className='tool'
      b.dataset.tool=id
      b.setAttribute('aria-label',label)
      b.setAttribute('aria-keyshortcuts',key==='-'?'-':key==='+'?'Plus':key)
      b.innerHTML=`${icon(path)}<span>${label}</span><kbd>${key}</kbd>`
      if(!originals[id])b.onclick=()=>run(id)
      else b.addEventListener('click',()=>Memos.pick(false),true)
      group.append(b)
      buttons.set(id,{b,label,key,help})
      keys.set(key.toLowerCase(),id)
    }
    el('tools-list').append(group)
  }

  let active=null,lastOptions='',hover=null
  const isPinning=()=>document.body.classList.contains('picking-memo')
  const title=node=>node.closest('.tile').querySelector('.tile-title[aria-pressed=true]')?.textContent||'Chart'
  const host=node=>node?.closest('.tile')
  function refresh(preferred){
    const charts=[...board.querySelectorAll('.tile:not([hidden]) .plot-tools')].filter(n=>
      n.navigation&&n.parentElement.querySelector('.chart:not([hidden])'))
    const next=[preferred,active,el('plot-tools')].find(n=>charts.includes(n))||charts[0]||null
    if(active!==next)host(active)?.classList.remove('tool-target')
    active=next
    const multiple=charts.length>1
    host(active)?.classList.toggle('tool-target',multiple)
    const labels=charts.map(n=>[host(n).dataset.tile,title(n)])
    const options=JSON.stringify(labels)
    if(lastOptions!==options){
      lastOptions=options
      target.replaceChildren(...labels.map(([id,name],i)=>new Option((i+1)+' | '+name,id)))
    }
    target.hidden=!multiple
    if(active)target.value=host(active).dataset.tile
    const nav=active?.navigation
    const mode=isPinning()?'memo':nav?.mode()
    for(const [id,{b}] of buttons){
      if(!originals[id]&&id!=='memo')b.setAttribute('aria-disabled',String(!nav?.supports(id)))
      b.setAttribute('aria-description',description(b))
      if(['pointer','box','lasso','zoom','pan','memo'].includes(id))b.setAttribute('aria-pressed',String(id===mode))
    }
    if(hover)explain(hover)
  }
  function run(id){
    if(id==='memo')return Memos.pick(!isPinning())
    if(!active?.navigation.supports(id))return
    Memos.pick(false)
    active.navigation.run(id)
    refresh()
  }
  function focusChart(e){
    const controls=e.target.closest('.tile')?.querySelector('.plot-tools')
    if(controls&&controls!==active)refresh(controls)
  }
  target.onchange=()=>refresh([...board.querySelectorAll('.plot-tools')].find(n=>host(n).dataset.tile===target.value))
  board.addEventListener('pointerdown',focusChart,true)
  board.addEventListener('focusin',focusChart)
  const observe=new MutationObserver(records=>{
    if(records.some(r=>r.target.matches('body,.tile,.plot-tools,.extra-panel,.comparison,.chart,.workspace')))refresh()
  })
  observe.observe(board,{subtree:true,attributes:true,attributeFilter:['hidden','data-gesture-mode','data-axes']})
  new MutationObserver(()=>refresh()).observe(board,{childList:true})
  observe.observe(document.body,{attributes:true,attributeFilter:['class']})

  const small=matchMedia('(max-width: 1050px)')
  const overlay=matchMedia('(max-width: 760px)')
  let preference
  const keyName=()=>small.matches?'soco.tools.narrow':'soco.tools.wide'
  function resize(expand){
    if(expand===undefined){
      let saved
      if(Demo.projectId)saved=preference
      else try{saved=localStorage.getItem(keyName())}catch{}
      expand=overlay.matches?false:saved?saved==='open':!small.matches
    }
    shell.classList.toggle('tools-compact',!expand)
    toggle.setAttribute('aria-label',expand?'Collapse tools':'Expand tools')
    toggle.setAttribute('aria-expanded',String(expand))
    toggle.title=toggle.getAttribute('aria-label')
    hideHint()
  }
  toggle.onclick=()=>{
    const expand=shell.classList.contains('tools-compact')
    resize(expand)
    if(overlay.matches)return
    if(Demo.projectId){
      preference=expand?'open':'closed'
      ProjectState.changed()
    }else try{localStorage.setItem(keyName(),expand?'open':'closed')}catch{}
  }
  window.ToolRail={
    snapshot:()=>overlay.matches?preference==null?undefined:preference==='open':!shell.classList.contains('tools-compact'),
    reset(expand){preference=typeof expand==='boolean'?expand?'open':'closed':undefined;resize()}
  }
  small.addEventListener('change',()=>resize())
  overlay.addEventListener('change',()=>resize())
  document.addEventListener('pointerdown',e=>{
    if(!rail.contains(e.target)){
      hideHint()
      if(overlay.matches)resize(false)
    }
  })
  rail.addEventListener('click',e=>{
    const tool=e.target.closest('.tool')
    if(!tool)return
    if(tool.getAttribute('aria-disabled')==='true')return explain(tool)
    hideHint()
    if(overlay.matches)resize(false)
  })
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||work.hidden||document.querySelector('dialog[open]'))return
    if(e.target.closest('textarea,select,input,[contenteditable],#memo-rail,.dock-menu,summary,a'))return
    if(e.key==='Escape'){
      hideHint()
      if(overlay.matches)resize(false)
      return
    }
    const id=keys.get(e.key.toLowerCase())||keys.get(e.code?.replace(/^Key/,'').toLowerCase())
    if(!id||e.repeat&&!['in','out'].includes(id))return
    const {b}=buttons.get(id)
    if(b.getAttribute('aria-disabled')==='true')return
    e.preventDefault()
    b.click()
  })
  function description(b){
    const id=b.dataset.tool
    const {help}=buttons.get(id)
    const nav=active?.navigation
    if(b.getAttribute('aria-disabled')==='true'){
      if(id==='box'||id==='lasso')return 'Available on cluster plots and in Cluster information > Data points.'
      if(!nav)return 'Choose a chart with adjustable axes.'
      return 'Matrix axes are fixed. Select a cell to inspect it.'
    }
    if(id==='pointer'&&nav?.kind()!=='points')
      return nav?.kind()==='matrix'?'Select a cell to inspect it.':'Select a bar to inspect its time windows.'
    if(nav?.verticalOnly()&&['pan','zoom','out','in'].includes(id))return help+' Only the vertical axis can be adjusted here.'
    return help
  }
  function explain(b){
    const {label,key}=buttons.get(b.dataset.tool)
    const text=description(b)
    hover=b
    const box=b.getBoundingClientRect()
    tip.innerHTML=`<strong>${label} <kbd>${key}</kbd></strong><div>${text}</div>`
    tip.hidden=false
    tip.style.left=Math.min(rail.getBoundingClientRect().right+7,innerWidth-tip.offsetWidth-10)+'px'
    tip.style.top=Math.max(6,Math.min(box.top,innerHeight-tip.offsetHeight-10))+'px'
  }
  function hideHint(){
    hover=null
    tip.hidden=true
  }
  for(const {b} of buttons.values()){
    b.onpointerenter=e=>{if(e.pointerType!=='touch')explain(b)}
    b.onpointerleave=b.onblur=hideHint
    b.onfocus=()=>{if(b.matches(':focus-visible'))explain(b)}
  }
  rail.addEventListener('scroll',hideHint)
  window.addEventListener('scroll',hideHint)
  resize()
  refresh()
})()

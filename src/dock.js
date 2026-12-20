window.Dock=(()=>{
  if(!state.layer)return
  const board=document.querySelector('.workspace')
  const clock=document.querySelector('.timeline')
  const pageTools=document.querySelector('.toolbar')
  const main=document.querySelector('.comparison')
  const core={main,review:document.querySelector('.preview'),report:el('report')}
  const cache=new Map(),sessions=new Map()
  let key='soco.layout.4.'+activeDataset
  const toolbar=document.createElement('div')
  toolbar.className='layout-bar'
  toolbar.innerHTML=`<select id="preset" aria-label="Panel layout"><option value="">Layout</option>
    <option value="wide">Wider chart</option><option value="balanced">Balanced columns</option></select>
    <button class="light" data-cmd="add">Add panel</button><button class="light" data-cmd="save">Save layout</button>
    <button class="quiet" data-cmd="undo" title="Undo layout change | Ctrl+Z" disabled>Undo</button>
    <button class="quiet" data-cmd="reset">Reset</button>`
  const taskTools=document.createElement('div')
  taskTools.className='task-tools'
  taskTools.setAttribute('role','group')
  taskTools.setAttribute('aria-label','Task panels')
  document.querySelector('.scope-bar').append(taskTools,toolbar)
  function panelButtons(){
    const tools=SocoModules.tools.filter(m=>m.owner===view)
    taskTools.hidden=!tools.length
    taskTools.replaceChildren(...tools.map(m=>{
      const b=document.createElement('button')
      b.className='light'
      b.dataset.taskPanel=m.id
      b.textContent=m.name
      const reason=Demo.common&&StudySource.reason(m.id)
      b.disabled=!!reason
      b.title=reason||m.description
      const id=Object.keys(l.extras).find(k=>l.extras[k].kind===m.id)
      const shown=id&&!l.hidden.includes(id)&&(l.floating[id]||Layout.find(Layout.visible(l),id)?.active===id)
      b.setAttribute('aria-pressed',String(!!shown))
      b.onclick=()=>shown?minimize(id):openModule(m.id)
      return b
    }))
  }
  const note=document.createElement('div')
  note.className='layout-note'
  note.setAttribute('role','status')
  const strip=document.createElement('div')
  strip.className='panel-strip'
  board.before(note,strip)
  const popup=document.createElement('div')
  popup.className='dock-menu'
  popup.hidden=true
  document.body.append(popup)
  const showVideo=document.createElement('button')
  showVideo.className='light'
  showVideo.textContent=SocoViews.clips?'Show replay':'Show video'
  showVideo.hidden=true
  document.querySelector('.navigation').prepend(showVideo)
  showVideo.onclick=()=>restore('review')
  el('mini-replay').onclick=()=>{
    if(!core.review.getClientRects().length)restore('review')
    else core.review.scrollIntoView({block:'center'})
  }
  const collapse=document.createElement('button')
  collapse.className='light'
  collapse.id='collapse-track'
  document.querySelector('.navigation').append(collapse)
  const bar=document.createElement('div')
  bar.className='method-switch'
  document.querySelector('.filters').insertBefore(bar,document.querySelector('.mode-picker'))
  let saved={},view,l,focus,lastRows,lastCompare,stamp=0
  const conditionsActive=()=>state.view==='analysis'&&!!SocoModules.conditions()&&
    (view==='analysis'?l:sessions.get('analysis'))?.dashboard==='soco.conditions'
  const canAdd=kind=>view!=='analysis'&&Layout.allowed(view,kind)
  const savedNames=()=>Object.keys(saved).filter(name=>!saved[name].owner||saved[name].owner===view)
  const stored=()=>{
    try{return JSON.parse(localStorage.getItem(key)??localStorage.getItem('soco.layout.3.'+activeDataset)??localStorage.getItem('soco.layout.2.'+activeDataset))||{}}catch{return {}}
  }
  const safeName=s=>/^[\p{L}\p{N} _-]{1,36}$/u.test(s)&&!['__proto__','constructor','prototype'].includes(s)
  function title(id){
    if(id==='main')return Panels.titles[view]
    if(id==='report')return SocoViews.get(view).report
    const kind=l.extras[id]?.kind
    return SocoModules.known(kind)?SocoModules.title(kind):Panels.title(id,l)
  }
  function message(s){
    note.textContent=s
    clearTimeout(stamp)
    stamp=setTimeout(()=>note.textContent='',5500)
  }
  function populate(){
    const sel=el('preset')
    sel.querySelectorAll('[data-saved]').forEach(n=>n.remove())
    for(const name of savedNames()){
      const op=new Option(name,'saved/'+name)
      op.dataset.saved=''
      sel.append(op)
    }
  }
  function snapshot(){
    if(l&&view)sessions.set(view,l)
    return {saved:Layout.copy(saved),views:Layout.copy(Object.fromEntries(sessions))}
  }
  function persist(){
    if(!l)return
    sessions.set(view,l)
    if(Demo.projectId)return ProjectState.changed()
    try{localStorage.setItem(key,JSON.stringify({saved,views:Object.fromEntries([...sessions].map(([k,v])=>[k,Layout.template(v)]))}))}
    catch{message('Browser storage unavailable. Export a session to keep this layout.')}
  }
  function init(data){
    data??=Demo.projectId?{}:stored()
    try{
      for(const [name,value]of Object.entries(data.saved||{}))if(safeName(name)&&Layout.valid(value))saved[name]=value
      for(const [k,v]of Layout.restoreViews(data.views))sessions.set(k,v)
    }catch{}
    populate()
  }
  function top(){
    bar.innerHTML=state.runs.map((v,i)=>`<select aria-label="Analysis ${i?'B':'A'}" data-run="${i}">${Summary.options(methods.map(m=>m[0]),v)}</select>`).join('')
    if(Demo.common)for(const select of bar.children){
      for(const option of select.options){
        option.disabled=!layers[state.layer].methods.includes(+option.value)
        if(option.disabled)option.title='Model unavailable for this layer.'
      }
      select.disabled=layers[state.layer].methods.length===1
      select.title=select.disabled?'Only one model in this layer.':''
    }
    bar.onchange=e=>{Compare.chooseMethod(state,+e.target.dataset.run,+e.target.value);update()}
    collapse.textContent=l.compact?'Expand timeline':'Collapse'
    clock.classList.toggle('collapsed',l.compact)
    collapse.setAttribute('aria-expanded',String(!l.compact))
  }
  collapse.onclick=()=>{l.compact=!l.compact;top();persist()}
  function handle(id){
    const item=document.createElement('section')
    item.className='tile'
    item.dataset.tile=id
    const head=document.createElement('div')
    head.className='tile-head'
    const content=core[id]||document.createElement('div')
    const extension=SocoModules.known(l.extras[id]?.kind)
    if(!core[id])content.className=extension?'module-panel':'extra-panel'
    item.append(head,content)
    board.append(item)
    const value={item,head,content,extension}
    cache.set(id,value)
    if(!core[id]&&!extension){
      Panels.setup(id,content,()=>l.extras[id],()=>{refresh(true);persist()})
      const panelObserver=new ResizeObserver(()=>{
        requestAnimationFrame(()=>{
          if(item.isConnected&&!item.hidden)Panels.paint(id,content)
        })
      })
      value.observer=panelObserver
      panelObserver.observe(content.querySelector('.chart'))
    }
    return value
  }
  function header(id,tabs){
    const p=cache.get(id),c=l.extras[id]
    const link=c?`<select data-link="${id}" aria-label="Selection link" title="${Panels.menus[c.mode]}">${Object.entries(Panels.modes).map(([key,name])=>
      `<option value="${key}" ${key===c.mode?'selected':''}>${name}</option>`).join('')}</select>`:''
    const parts=tabs.map(k=>`<button class="tile-title" data-tab="${k}" aria-pressed="${id===k}" title="${title(k)} | Drag to move, double-click to focus">${title(k)}</button>`).join('')
    const splitButton=(side,icon)=>`<button class="split-tab" data-split="${side}" aria-label="Split ${title(id)} ${side}" title="Split active tab ${side==='bottom'?'below':'right'}">
      <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><rect x="1.5" y="2.5" width="15" height="13" rx="2"/>${icon}</svg></button>`
    const split=tabs.length>1?
      splitButton('right','<path d="M9 3v12"/><path fill="currentColor" stroke="none" d="M11 5h3.5v8H11z"/>')+
      splitButton('bottom','<path d="M2 9h14"/><path fill="currentColor" stroke="none" d="M4 11h10v2.5H4z"/>'):''
    const memo=id==='review'?'':`<button data-memo-add="${id}" title="Add memo to ${title(id)}" aria-label="Add memo to ${title(id)}"><svg class="icon"><use href="#memo-icon"/></svg></button>`
    p.head.innerHTML=`<div class="tile-tabs">${parts}</div>${link}${split}${memo}<button data-mini="${id}" aria-label="Minimize ${title(id)}" title="Minimize">-</button>
      <button data-menu="${id}" title="Panel options" aria-label="${title(id)} options">...</button>`
    const tabsEl=p.head.querySelector('.tile-tabs')
    const current=tabsEl.querySelector('[aria-pressed=true]')
    if(current)tabsEl.scrollLeft=Math.max(0,current.offsetLeft-tabsEl.offsetLeft-(tabsEl.clientWidth-current.offsetWidth)/2)
  }
  function showAt(id,rect,tabs=[id],floating=false){
    const p=cache.get(id)
    p.item.hidden=false
    p.item.classList.toggle('floating',floating)
    if(floating)resizing.floating(p.item,id,rect,title(id))
    Object.assign(p.item.style,{left:rect.x+'px',top:rect.y+'px',width:rect.w+'px',height:rect.h+'px'})
    const stamp=JSON.stringify([view,tabs,tabs.map(title),l.extras[id]?.mode,id])
    if(stamp!==p.heading){header(id,tabs);p.heading=stamp}
  }
  function minimum(tabs,width){
    const compare=state.runs.length===2||LayerView.active()
    const wide=compare&&tabs.includes('main')
    const mainH=LayerView.active()?view==='clusters'?434:394:wide&&width<550?720:385
    const h=Math.max(...tabs.map(id=>id==='main'?mainH:
      id==='review'?(view==='relationships'?387:330):id==='report'?(view==='relationships'?200:135):235))
    const desired=LayerView.active()?state.layerMode.keys.length*(width>=1020?245:210):550
    const minW=wide?LayerView.active()?state.layerMode.keys.length*178:420:210
    const minH=Math.max(...tabs.map(id=>id==='main'?210:id==='review'?175:id==='report'?76:120))
    return {w:wide?desired:268,h,minW,minH}
  }
  const bound=(x,lo,hi)=>Math.min(Math.max(x,lo),hi)
  const project=layout=>Layout.plan(layout,board.clientWidth,Math.max(545,innerHeight-board.offsetTop-clock.offsetHeight-12),minimum)
  function place(){
    if(!l)return
    if(view==='analysis'){
      showVideo.hidden=true
      AnalysisTools.place(board,l,cache,focus,title)
      return
    }
    const width=board.clientWidth
    const fit=project(l)
    const enlarged=focus&&cache.has(focus)
    const height=enlarged?Math.max(490,innerHeight-230):fit.height
    const tiles=enlarged?[{id:focus,x:0,y:0,w:width,h:height,tabs:[focus]}]:fit.tiles
    board.classList.toggle('focused',!!enlarged)
    board.style.height=height+'px'
    const lines=new Set(enlarged?[]:fit.dividers.map(resizing.divider))
    board.querySelectorAll('.divider').forEach(d=>{d.hidden=!lines.has(d)})
    const visible=new Set()
    for(const rect of tiles){
      visible.add(rect.id)
      showAt(rect.id,rect,rect.tabs)
    }
    if(!enlarged)for(const [id,r]of Object.entries(l.floating)){
      if(l.hidden.includes(id))continue
      visible.add(id)
      const w=bound(r[2],250,width),h=bound(r[3],190,height)
      showAt(id,{x:bound(r[0],0,width-w),y:bound(r[1],0,height-h),w,h},[id],true)
    }
    for(const [id,p]of cache)if(!visible.has(id))p.item.hidden=true
    showVideo.hidden=visible.has('review')
  }
  function refresh(force=false){
    if(view!==state.view){
      resizing.cancel()
      drag.cancel()
      focus=null
      popup.hidden=true
      el('enlarge').textContent='Enlarge'
      view=state.view
      const fixed=view==='analysis'
      board.classList.toggle('dashboard',fixed)
      if(!fixed)board.classList.remove('placeholder')
      if(fixed){
        board.id='analysis-dashboard'
        board.setAttribute('role','tabpanel')
      }else{
        board.removeAttribute('id')
        board.removeAttribute('role')
        board.removeAttribute('aria-label')
      }
      const addButton=document.querySelector('[data-cmd=add]')
      addButton.hidden=fixed
      addButton.disabled=fixed
      populate()
      l=sessions.get(view)||Layout.preset(view)
      sessions.set(view,l)
      force=true
    }
    if(force){
      const empty=view==='analysis'&&!AnalysisTools.active(l)
      board.hidden=empty
      clock.hidden=empty||view==='analysis'&&AnalysisTools.placeholder(AnalysisTools.active(l))
      if(clock.hidden&&player.playing)player.pause()
      toolbar.hidden=view==='analysis'
      panelButtons()
      AnalysisTools.render(l,empty)
    }
    undoButton.disabled=!histories.get(view)?.length
    const ids=[...Layout.core,...Object.keys(l.extras)]
    for(const [id,p]of cache)if(!ids.includes(id)||p.extension!==SocoModules.known(l.extras[id]?.kind)){
      SocoModules.dispose(id)
      p.observer?.disconnect()
      p.item.remove()
      cache.delete(id)
      Panels.contexts.delete(id)
    }
    for(const id of ids)if(!cache.has(id))handle(id)
    strip.innerHTML=(board.hidden||view==='analysis'?[]:l.hidden).map(id=>`<button class="light" data-restore="${id}">+ ${title(id)}</button>`).join('')+
      (focus?'<button class="action" data-exit>Restore '+(view==='analysis'?'dashboard':'panels')+' | Esc</button>':'')
    strip.hidden=!strip.childElementCount
    if(Demo.common&&!force&&lastRows!==state.rows)panelButtons()
    if(force||Demo.common&&lastRows!==state.rows||!bar.childElementCount||bar.children.length!==state.runs.length)top()
    else state.runs.forEach((v,i)=>bar.children[i].value=v)
    if(force||lastRows!==state.rows||lastCompare!==state.runs.length){
      place()
      lastRows=state.rows
      lastCompare=state.runs.length
    }
    if(!state.active)return
    window.BehaviorWorkbench?.sync(view==='analysis'?AnalysisTools.active(l):null)
    const runKey=[state.rows,state.selection,state.view,state.runs.join(','),state.scope]
    for(const [id,c]of Object.entries(l.extras)){
      const p=cache.get(id)
      if(p.item.hidden||document.body.classList.contains('study-comparing')){
        SocoModules.dispose(id)
        if(p.extension&&p.content.childElementCount)p.content.replaceChildren()
        continue
      }
      if(p.extension){
        SocoModules.render(id,c,p.content,settingsChanged,force)
        continue
      }
      const prev=Panels.contexts.get(id)
      if(force||!prev||prev.key?.some((e,i)=>e!==runKey[i])){
        Panels.render(id,c,p.content)
        Panels.contexts.get(id).key=runKey
      }else if(prev.ctx.active.id!==state.active.id){
        prev.ctx.active=prev.ctx.all[state.active.id]
        if(!['rows','relationships'].includes(c.kind))Panels.paint(id,p.content)
      }
    }
  }
  function settingsChanged(){
    refresh()
    persist()
  }
  function changed(){
    popup.hidden=true
    focus=null
    el('enlarge').textContent='Enlarge'
    refresh(true)
    persist()
  }
  const histories=new Map()
  const undoButton=toolbar.querySelector('[data-cmd="undo"]')
  function remember(before=Layout.copy(l)){
    const entries=histories.get(view)||[]
    entries.push(before)
    if(entries.length>12)entries.shift()
    histories.set(view,entries)
    undoButton.disabled=false
  }
  function undo(){
    const before=histories.get(view)?.pop()
    if(!before)return
    l=before
    changed()
  }
  function minimize(id){
    remember()
    Layout.minimize(l,id)
    changed()
  }
  function revealPanel(id){
    const item=cache.get(id)?.item
    if(!item||item.hidden)return
    const r=item.getBoundingClientRect()
    const top=getComputedStyle(pageTools).position==='sticky'?pageTools.offsetHeight+6:6
    const bottom=innerHeight-clock.offsetHeight-6
    if(r.top<top||r.height>bottom-top)window.scrollBy(0,r.top-top)
    else if(r.bottom>bottom)window.scrollBy(0,r.bottom-bottom)
  }
  function restore(id,dock=false){
    if(view==='analysis')return
    remember()
    Layout.reveal(l,id,dock)
    changed()
    revealPanel(id)
  }
  function floatPanel(id,box){
    remember()
    l.floating[id]=box
    changed()
  }
  function commitDrop({id,to,side,position,box}){
    if(box)return floatPanel(id,box)
    remember()
    Layout.move(l,id,to,side,position)
    changed()
    revealPanel(id)
  }
  function splitTab(id,side){
    remember()
    Layout.separate(l,id,side)
    changed()
    revealPanel(id)
  }
  function add(kind,source){
    if(view!==state.view||!canAdd(kind)||source&&l.extras[source]&&l.extras[source].kind!==kind)return
    if(Object.keys(l.extras).length>=12)return message('Close an extra panel before adding another.')
    remember()
    let n=1
    while(l.extras['p'+n])n++
    const id='p'+n
    const c=l.extras[source]?Layout.copy(l.extras[source]):{kind,mode:'highlight',page:0}
    if(source==='main'){
      c.method=state.runs[0]
      c.metric=state.query.metric
      c.chart=state.query.chart
      if(kind==='relationships')c.relation=state.relation
      if(state.hidden.size===state.names.length-1)c.code=state.names.findIndex((_,i)=>!state.hidden.has(i))
    }
    l.extras[id]=c
    const shown=Layout.ids(Layout.visible(l))
    const home=[source,'main',...shown].find(k=>shown.includes(k))
    Layout.move(l,id,home,source?'right':SocoModules.known(kind)?'top':'bottom')
    changed()
    revealPanel(id)
  }
  function showMenu(target,body){
    const box=target.getBoundingClientRect()
    popup.innerHTML=body
    popup.hidden=false
    popup.style.left=bound(box.right-popup.offsetWidth,6,innerWidth-popup.offsetWidth-6)+'px'
    popup.style.top=bound(box.bottom+6,6,innerHeight-popup.offsetHeight-6)+'px'
  }
  const cmd=(name,label)=>`<button data-cmd="${name}">${label}</button>`
  function panelMenu(id,anchor){
    const shown=Layout.visible(l)
    const near=Layout.find(shown,id)?.tabs||[]
    const choices=Layout.ids(shown).filter(k=>k!==id).sort((a,b)=>Number(near.includes(b))-Number(near.includes(a)))
    const move=choices.length?`<div class="move-choices"><strong>Move next to</strong><select aria-label="Destination" id="move-target">${choices.map(k=>`<option value="${k}">${title(k)} | ${k}</option>`).join('')}</select><div>${Layout.sides.map(side=>cmd('move/'+side,side==='center'?'Stack':side[0].toUpperCase()+side.slice(1))).join('')}</div></div>`:''
    popup.dataset.source=id
    showMenu(anchor,cmd('focus',focus?'Restore panels':'Focus')+
      (l.floating[id]?cmd('dock','Dock panel'):cmd('float','Float in workspace'))+
      cmd('pop','Open companion window')+
      (id==='main'&&!(view==='relationships'&&state.relation==='method')||l.extras[id]?cmd('copy','Duplicate'):'')+
      (l.extras[id]?cmd('delete','Remove panel'):'')+move)
  }
  function focusOn(id){
    if(view==='analysis'&&id!=='review')return
    focus=focus===id?null:id
    el("enlarge").textContent=focus==="review"?"Fit":"Enlarge"
    popup.hidden=true
    refresh(true)
    if(focus)strip.scrollIntoView({block:'start'})
  }
  function companion(id){
    const win=window.open('','_blank','popup,width=820,height=660')
    if(!win){
      floatPanel(id,[45,30,495,405])
      return message('Pop-up blocked. The panel is floating here.')
    }
    const node=cache.get(id).content
    const openingView=view
    const doc=win.document
    doc.title='behaviall | '+title(id)
    for(const sheet of document.querySelectorAll('link[rel=stylesheet]')){
      const tag=sheet.cloneNode()
      tag.href=sheet.href
      doc.head.append(tag)
    }
    const stage=doc.createElement('div')
    stage.className='companion'
    const btn=doc.createElement('button')
    btn.className='light'
    btn.textContent='Play / Pause'
    btn.onclick=player.toggle
    const time=doc.createElement('span')
    doc.body.append(btn,time,stage)
    let old=null
    function paint(){
      if(win.closed)return
      if(!node.isConnected||view!==openingView){time.textContent="  Source panel closed";return}
      time.textContent='  '+el('clock').textContent
      if(id==='review'){
        if(!stage.firstElementChild)stage.append(doc.createElement('canvas'),doc.createElement('div'))
        ClipVideo.mirror(stage,720)
      }else if(old!==node.innerHTML){
        old=node.innerHTML
        const charts=node.querySelectorAll('.chart:not([hidden]) svg')
        stage.replaceChildren(...(charts.length?[...charts]:[node]).map(n=>n.cloneNode(true)))
        stage.querySelectorAll('button,select,input').forEach(n=>n.disabled=true)
        stage.querySelectorAll('svg[width]').forEach(n=>n.setAttribute('viewBox',`0 0 ${n.getAttribute('width')} ${n.getAttribute('height')}`))
      }
      setTimeout(paint,id==='review'?40:350)
    }
    paint()
  }
  toolbar.querySelector('[data-cmd=add]').onclick=e=>{
    if(view==='analysis')return
    popup.dataset.source=''
    const modules=SocoModules.tools.filter(m=>m.owner===view)
    const extras=Layout.kinds.filter(canAdd).filter(k=>k!=='rows'||!board.hidden)
    const add=extras.map(k=>cmd('add/'+k,k==='rows'?Panels.titles[k]:'Another '+Panels.titles[k].toLowerCase()))
    const available=modules.map(m=>{
      const reason=Demo.common&&StudySource.reason(m.id)
      return reason?`<button disabled title="${reason}">${SocoModules.title(m.id)}</button>`:cmd('module/'+m.id,SocoModules.title(m.id))
    })
    showMenu(e.currentTarget,l.hidden.map(k=>cmd('restore/'+k,'Restore '+title(k))).join('')+
      add.join('')+available.join(''))
  }
  toolbar.onclick=e=>{
    const c=e.target.dataset.cmd
    popup.dataset.source=''
    if(c==='undo')return undo()
    if(c==='reset'){remember();l=Layout.preset(view);changed()}
    if(c==='save')showMenu(e.target,`<label>Layout name<input id="layout-name" maxlength="36" placeholder="My layout"></label>${cmd('save-as','Save layout')}`+
      savedNames().map(n=>cmd('forget/'+n,'Remove | '+n)).join(''))
  }
  popup.onclick=e=>{
    const c=e.target.dataset.cmd
    if(!c)return
    const id=popup.dataset.source
    const [op,arg]=c.split('/')
    if(op==='focus')return focusOn(id)
    if(op==='move')return commitDrop({id,to:el('move-target').value,side:arg})
    if(op==='float')return floatPanel(id,[40,28,495,415])
    if(op==='pop'){popup.hidden=true;return companion(id)}
    if(op==='restore'||op==='dock')return restore(arg||id,op==='dock')
    if(op==='module')return openModule(arg)
    if(op==='add')return add(arg)
    if(op==='copy')return add(l.extras[id]?.kind||state.view,id)
    if(op==='delete'){remember();Layout.detach(l,id);delete l.extras[id]}
    if(op==='save-as'){
      const name=el('layout-name').value.trim()
      if(!safeName(name))return message('Use letters, numbers, spaces, underscores or hyphens.')
      if(saved[name]?.owner&&saved[name].owner!==view)return message('Choose another name. This one is used on another tab.')
      saved[name]={...Layout.template(l),owner:view}
      populate()
      message('Layout saved | '+name)
    }
    if(op==='forget'){delete saved[arg];populate()}
    changed()
  }
  el('preset').onchange=e=>{
    const p=e.target.value
    e.target.value=''
    if(!p)return
    if(p.startsWith('saved/')){
      const name=p.slice(6)
      if(!savedNames().includes(name))return
      remember()
      l=Layout.normalize(Layout.copy(saved[name]),view)
    }else{
      if(l.tree?.axis!=='x')return message('Split the workspace into columns to adjust their widths.')
      remember()
      l.tree.ratio=p==='wide'?.72:.5
    }
    changed()
  }
  strip.onclick=e=>{if(e.target.dataset.restore)restore(e.target.dataset.restore);if(e.target.hasAttribute('data-exit'))focusOn(focus)}
  board.addEventListener('click',e=>{
    const d=e.target.closest('button')?.dataset||{}
    if(d.split)return splitTab(e.target.closest('.tile').dataset.tile,d.split)
    if(d.menu)panelMenu(d.menu,e.target)
    if(d.mini)minimize(d.mini)
    if(d.tab&&e.target.getAttribute('aria-pressed')==='false'){Layout.find(l.tree,d.tab).active=d.tab;changed()}
  })
  board.addEventListener('change',e=>{
    const id=e.target.dataset.link
    if(!id)return
    const c=l.extras[id]
    if(c.mode==='pin'){delete c.pinned;delete c.pinnedEdges;delete c.mouse;delete c.pairIndex}
    c.mode=e.target.value
    c.page=0
    if(c.mode==='pin'){
      Panels.pin(c)
      if(SocoModules.known(c.kind)){
        c.fixedRuns=[...state.runs]
        const edges=state.selectedEdges??state.edgeScope
        if(edges)c.pinnedEdges=Array.from(edges).filter(i=>!state.selection||state.selection.has(i)&&state.selection.has(Links.next(i)))
      }
    }else if(SocoModules.known(c.kind)){
      delete c.fixedRuns
      delete c.layer
      delete c.method
    }
    changed()
  })
  board.addEventListener('dblclick',e=>{if(e.target.dataset.tab)focusOn(e.target.dataset.tab)})
  const resizing=PanelResize.bind(board,{layout:()=>l,place,commit:before=>{remember(before);persist()}})
  const drag=PanelDrag.bind(board,{layout:()=>l,project,commit:commitDrop,focused:()=>!!focus||view==='analysis'})
  document.addEventListener('keydown',e=>{
    if(!(e.ctrlKey||e.metaKey)||e.shiftKey||e.altKey||e.key.toLowerCase()!=='z'||undoButton.disabled)return
    if(e.target.closest('input,select,textarea,[contenteditable]')||document.querySelector('dialog[open]')||!popup.hidden)return
    e.preventDefault()
    resizing.cancel()
    drag.cancel()
    undo()
  })
  document.addEventListener('pointerdown',e=>{if(!popup.contains(e.target))popup.hidden=true})
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){popup.hidden=true;if(focus)focusOn(focus)}})
  el('enlarge').onclick=()=>focusOn('review')
  if(state.active)init()
  refresh(true)
  board.querySelector('aside')?.remove()
  const observer=new ResizeObserver(()=>requestAnimationFrame(place))
  observer.observe(board)
  observer.observe(clock)
  window.addEventListener('resize',place)
  function openModule(kind,settings){
    if(state.view!==view)return
    if(view==='analysis'&&kind===null){
      delete l.dashboard
      l.overview=true
      changed()
      return
    }
    if(!SocoModules.known(kind))return
    if(view==='analysis'){
      if(AnalysisTools.open(l,kind,settings))changed()
      return
    }
    if(!canAdd(kind))return
    const id=Object.keys(l.extras).find(i=>l.extras[i].kind===kind)
    if(!id)return add(kind)
    if(l.hidden.includes(id))return restore(id)
    const slot=Layout.find(l.tree,id)
    if(slot)slot.active=id
    changed()
    revealPanel(id)
  }
  function reset(data){
    resizing.cancel()
    for(const id of cache.keys())SocoModules.dispose(id)
    histories.clear()
    sessions.clear()
    saved={}
    key='soco.layout.4.'+activeDataset
    lastRows=focus=view=l=null
    board.classList.remove('large')
    init(data)
  }
  return {refresh,reset,snapshot,openModule,conditionsActive,layout:()=>Layout.copy(l),restore:(v,value)=>{
    if(Layout.valid(value)){sessions.set(v,Layout.normalize(Layout.copy(value),v));histories.delete(v);view=null;focus=null}
  },add,focusOn}
})()

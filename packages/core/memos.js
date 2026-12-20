const Memos=(()=>{
  if(!state.layer)return
  let storage
  try{storage=window.localStorage}catch{}
  const store=project=>MemoStore.create(activeDataset,storage,Session.valid,MemoAnchors.keyAt,MemoAnchors.validState,project,()=>ProjectState.changed(false))
  let db=store(),legacy=null
  const launch=el('memos')
  const icon='<svg class="icon" aria-hidden="true"><use href="#memo-icon"/></svg>'
  const selection=el('memo-selection')
  const rail=document.createElement('aside')
  rail.id='memo-rail'
  rail.hidden=true
  rail.setAttribute('aria-label','Memos')
  rail.innerHTML=`<header><h2>Memos</h2><button id="memo-close" aria-label="Close memos" title="Close (Esc)"><svg class="icon"><use href="#close"/></svg></button></header>
    <div class="memo-actions"><button id="memo-new" class="action">${icon} Add memo</button><button id="memo-pick" class="light">Pick on chart</button></div>
    <div id="memo-tools"><input id="memo-search" type="search" placeholder="Search memos and replies" aria-label="Search memos"><select id="memo-filter" aria-label="Memo status"><option value="all">All</option><option value="open">Open</option><option value="resolved">Resolved</option></select></div>
    <div id="memo-feedback" role="status"></div>
    <div id="memo-list"></div>
    <footer><span id="memo-total"></span><button id="memo-export">Export</button><button id="memo-import">Import</button><input id="memo-file" type="file" hidden accept=".json,application/json"></footer>`
  const helper=document.createElement('div')
  helper.id='memo-picker'
  helper.hidden=true
  helper.innerHTML='Pick a state in the legend or chart, a bar, a matrix cell or an analysis panel. <button>Cancel</button>'
  const quote=document.createElement('button')
  quote.id='memo-quote'
  quote.className='action'
  quote.innerHTML=icon+'Add memo'
  quote.hidden=true
  document.body.append(rail,helper,quote)
  let selected=null,editor=null,picking=false,subset=null,excerpt=null,confirming=null
  const list=el('memo-list'),search=el('memo-search'),filter=el('memo-filter')
  const notify=text=>{el('memo-feedback').textContent=[text,db.warning].filter(Boolean).join(' ')}
  const pins=memoPins(group=>{
    if(!discard())return
    reset()
    subset=new Set(group.map(m=>m.id))
    show()
  },row=>focus(row,false))
  function node(name,cls,text){
    const n=document.createElement(name)
    n.className=cls
    n.textContent=text
    return n
  }
  function button(label,action,cls=''){
    const b=node('button',cls,label)
    b.type='button'
    b.onclick=action
    return b
  }
  function safe(fn){
    try{fn()}catch(e){notify(e.message||'This memo could not be saved.')}
  }
  function reset(){
    subset=null
    filter.value='all'
    search.value=''
    selected=null
    confirming=null
  }
  function discard(){
    if(editor&&editor.value.trim()!==(editor.original||'')&&!window.confirm('Discard your unsaved changes?'))return false
    editor=null
    confirming=null
    return true
  }
  function visible(open){
    const needsLayout=rail.hidden===open
    rail.hidden=!open
    document.body.classList.toggle('memos-open',open)
    launch.setAttribute('aria-expanded',String(open))
    if(needsLayout)window.dispatchEvent(new Event('resize'))
    quote.hidden=true
  }
  function show(){
    visible(true)
    render()
    notify('')
  }
  function close(){
    if(!discard())return
    visible(false)
    pins(db.list(),null)
    launch.focus({preventScroll:true})
  }
  function focus(row,go){
    if(!discard())return
    if(!go)reset()
    selected=row.id
    const message=go&&MemoAnchors.open(row)
    if(go&&!message&&innerWidth<1180){
      visible(false)
      render()
      return
    }
    show()
    if(message)notify(message)
    scrollToThread()
  }
  function scrollToThread(){
    const card=list.querySelector('.memo-card.selected')
    if(card)list.scrollTop=card.offsetTop-5
  }
  function start(item,mode='new',comment=null){
    if(!discard())return
    if(picking)pick(false)
    if(mode==='new')reset()
    selected=item.id||null
    const original=comment?.text||''
    editor={item,mode,comment,original,value:original}
    show()
    list.scrollTop=0
    el('memo-body').focus({preventScroll:true})
  }
  function add(panel,selectionText,sample=false){
    if(editor&&!discard())return
    start(MemoAnchors.current(panel,selectionText,sample))
  }
  function editorCard(){
    const {item,mode,comment}=editor
    const card=node('article','memo-card selected','')
    card.append(node('strong','',mode==='new'?'New memo':mode==='reply'?'Reply':'Edit message'))
    const destination=node('div','memo-location','')
    const meta=node('div','memo-meta','')
    const targets=mode==='new'?MemoAnchors.targets(item):[]
    const details=()=>{
      destination.textContent=MemoAnchors.describe(item.view,item.anchor)
      meta.textContent=MemoAnchors.context(item.view,item.anchor)
    }
    details()
    if(targets.length){
      const wrap=node('label','memo-target','Attach to')
      const select=node('select','','')
      select.id='memo-target'
      for(const [i,t] of targets.entries()){
        const a=item.anchor,b=t.anchor
        const chosen=a.kind===b.kind&&a.run===b.run&&a.code===b.code
        select.add(new Option(t.label,String(i),false,chosen))
      }
      select.onchange=()=>{
        item.anchor=targets[select.selectedIndex].anchor
        details()
      }
      wrap.append(select)
      card.append(wrap)
    }
    card.append(destination,meta)
    if(!targets.length&&item.anchor.kind!=='state')card.append(node('blockquote','',item.anchor.quote||item.anchor.label))
    if(mode==='reply')card.append(node('p','memo-copy',item.comments.at(-1).text))
    const area=document.createElement('textarea')
    area.id='memo-body'
    area.maxLength=4000
    area.rows=5
    area.value=editor.value
    area.placeholder=mode==='reply'?'Write a reply...':'Write a memo...'
    area.setAttribute('aria-label',mode==='reply'?'Reply text':'Memo text')
    const actions=node('div','memo-buttons','')
    const cancel=button('Cancel',()=>{
      editor=null
      render()
      scrollToThread()
    },'light')
    const submit=button(mode==='new'?'Post memo':mode==='edit'?'Save':'Reply',()=>safe(()=>{
      const text=area.value.trim()
      if(!text)return
      const snapshot=item.anchor.kind==='state'?{...item.view,selection:null,selectedEdges:null,link:null,brushRun:null}:item.view
      const key=mode==='new'?db.add(snapshot,item.anchor,text):db.change(item.id,mode,text,comment?.id)
      editor=null
      reset()
      selected=key
      render()
      list.scrollTop=0
      notify(db.managed?'Save the project in Project > Manage files to include this memo.':'')
    }),'action')
    submit.disabled=!area.value.trim()
    area.oninput=()=>{editor.value=area.value;submit.disabled=!editor.value.trim()}
    area.onkeydown=e=>{
      if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();submit.click()}
    }
    actions.append(cancel,submit)
    card.append(area,actions)
    list.append(card)
  }
  function thread(row){
    const {view,id,comments,resolved,anchor}=row
    const opened=id===selected
    const card=node('article','memo-card'+(opened?' selected':'')+(resolved?' resolved':''),'')
    const title=button(MemoAnchors.describe(view,anchor),()=>focus(row,true),'memo-location')
    title.title='Return to this analysis'
    const label=anchor.kind==='state'?'':anchor.quote||anchor.label
    card.append(title,node('div','memo-meta',MemoAnchors.context(view,anchor)))
    if(label)card.append(node('blockquote','',label))
    const stamp=ms=>new Date(ms).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
    const toggle=()=>{
      selected=opened?null:id
      confirming=null
      render()
      if(!opened)scrollToThread()
    }
    const root=button(comments[0].text,toggle,'memo-copy')
    root.setAttribute('aria-expanded',String(opened))
    card.append(root)
    const phrase=search.value.trim().toLowerCase()
    if(!opened&&phrase){
      const match=comments.slice(1).find(c=>c.text.toLowerCase().includes(phrase))
      if(match)card.append(button('Reply | '+match.text,toggle,'memo-copy memo-response'))
    }
    const bar=node('div','memo-byline','')
    bar.append(node('small','',(resolved?'Resolved | ':'')+stamp(row.updated)+(comments[0].edited?' | Edited':'')))
    const replies=comments.length-1
    bar.append(button(opened?'Collapse':replies?replies+(replies===1?' reply':' replies'):'Reply',opened||replies?toggle:()=>start(row,'reply')))
    card.append(bar)
    if(!opened){list.append(card);return}
    function remove(c){
      confirming=c.id
      render()
    }
    for(const [i,c] of comments.entries()){
      if(i){
        card.append(node('p','memo-copy memo-response',c.text),node('small','memo-meta',stamp(c.at)+(c.edited?' | Edited':'')))
      }
      const actions=node('div','memo-buttons','')
      if(confirming===c.id){
        actions.append(node('span','','Delete '+(i?'reply?':'thread?')),button('Cancel',()=>{confirming=null;render()}),
          button('Delete',()=>safe(()=>{
            selected=db.change(id,i?'remove':'delete','',c.id)
            confirming=null
            render()
            notify('')
          }),'memo-danger'))
      }else{
        if(!i)actions.append(button(resolved?'Reopen':'Resolve',()=>safe(()=>{
          db.change(id,'resolve')
          selected=null
          render()
          notify(resolved?'Memo reopened.':'Memo resolved.')
        })))
        actions.append(button('Edit',()=>start(row,'edit',c)),button('Delete',()=>remove(c),'memo-danger'))
      }
      card.append(actions)
    }
    const controls=node('div','memo-buttons memo-end','')
    controls.append(button('Go to analysis',()=>focus(row,true),'light'),button('Reply',()=>start(row,'reply'),'action'))
    card.append(controls)
    list.append(card)
  }
  function refresh(){
    const rows=db.list()
    const count=rows.filter(t=>!t.resolved).length
    el('memo-count').textContent=count||''
    el('memo-count').hidden=!count
    pins(rows,rail.hidden?null:selected)
    return rows
  }
  function render(){
    const rows=refresh()
    const text=search.value.trim().toLowerCase()
    const match=(view,words,anchor)=>[MemoAnchors.describe(view,anchor),MemoAnchors.context(view,anchor),...words].join(' ').toLowerCase().includes(text)
    const entries=rows.filter(t=>(!subset||subset.has(t.id))&&
      (filter.value==='all'||(filter.value==='resolved')===t.resolved)&&
      match(t.view,[t.anchor.label,t.anchor.quote,t.anchor.kind==='state'?'state '+(t.anchor.code+1):'',...t.comments.map(c=>c.text)],t.anchor))
    const saved=subset||filter.value!=='all'?[]:Session.notes().filter(s=>match(s,[s.note]))
    const editing=!!editor
    el('memo-tools').hidden=editing
    rail.querySelector('.memo-actions').hidden=editing
    rail.querySelector('footer').hidden=editing
    el('memo-total').textContent=entries.length+(entries.length===1?' memo':' memos')+(saved.length?' | '+saved.length+' saved':'')
    el('memo-export').disabled=!rows.length
    list.replaceChildren()
    if(editing)return editorCard()
    if(db.canRecover)list.append(button('Restore unsaved browser draft',()=>{
      if(!window.confirm('Replace the displayed memos with the draft from this browser? Project files will stay unchanged until you save.'))return
      db.recover()
      reset()
      render()
      notify('Browser draft restored. Save the project to keep these changes.')
    },'light'))
    if(legacy?.threads.some(t=>!db.get(t.id)))list.append(button('Import earlier browser memos',()=>safe(()=>{
      if(!window.confirm('These older memos were shared by all projects using this dataset. Add them to this project?'))return
      const added=db.merge(legacy)
      legacy=null
      reset()
      render()
      notify('Imported '+added+' earlier memos. Save the project to keep them.')
    }),'light'))
    if(subset)list.append(button('Show all memos',()=>{reset();render()},'light'))
    if(!entries.length&&!saved.length){
      const empty=node('div','memo-empty','')
      if(rows.length||text||filter.value!=='all')empty.append(node('strong','','No matching memos'))
      else empty.append(node('strong','','No memos yet'),node('p','','Right-click a point or legend entry, or use Pin memo to comment on a chart.'))
      list.append(empty)
    }
    for(const t of entries)thread(t)
    if(saved.length)list.append(node('h3','','Notes from Session'))
    for(const view of saved){
      const item=node('article','memo-card','')
      item.append(button(MemoAnchors.describe(view),()=>{
        Session.restore(view,{keepPlayback:true})
        if(innerWidth<1180)close()
      },'memo-location'),node('p','memo-copy',view.note))
      list.append(item)
    }
  }
  let reopen=false
  function pick(value){
    if(value===picking||value&&editor&&!discard())return
    if(value)reopen=!rail.hidden
    picking=value
    helper.hidden=!value
    document.body.classList.toggle('picking-memo',value)
    if(value)visible(false)
    else if(reopen)show()
  }
  helper.querySelector('button').onclick=()=>pick(false)
  launch.onclick=()=>{if(picking){pick(false);if(rail.hidden)show()}else if(rail.hidden){show();scrollToThread()}else close()}
  el('memo-new').onclick=()=>add()
  el('memo-pick').onclick=()=>pick(true)
  el('memo-close').onclick=close
  selection.onclick=()=>add('main',null,true)
  search.oninput=filter.onchange=()=>{confirming=null;subset=null;render();list.scrollTop=0}
  el('memo-import').onclick=()=>el('memo-file').click()
  el('memo-file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    try{
      if(file.size>32e6)throw Error('Choose a memo file under 32 MB.')
      const target=db
      const data=JSON.parse(await file.text())
      if(target!==db)return
      const count=db.merge(data)
      reset()
      render()
      notify('Imported '+count+' new '+(count===1?'memo.':'memos.'))
    }catch(err){notify(err instanceof SyntaxError?'Choose a valid memo JSON file.':err.message)}
    finally{e.target.value=''}
  }
  el('memo-export').onclick=()=>{
    const link=document.createElement('a')
    link.download='behaviall-memos-'+activeDataset+'.json'
    link.href=URL.createObjectURL(new Blob([db.dump()],{type:'application/json'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),2000)
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-memo-add]')
    if(button)add(button.dataset.memoAdd)
  })
  const pickable='.tile:not([data-tile="review"])'
  function pinpoint(e){
    if(editor||e.target.closest('.memo-pin')||!e.target.closest(pickable))return
    if(!e.target.closest('.chart,#legend [data-state],.module-panel,.extra-panel,#report,.tile-head,.comparison'))return
    if(e.target.closest('select,textarea,input,a,button:not(.module-panel button,[data-state],.tile-title)'))return
    const anchor=MemoAnchors.locate(e)
    if(!anchor)return
    e.preventDefault()
    e.stopImmediatePropagation()
    if(picking){
      picking=false
      helper.hidden=true
      document.body.classList.remove('picking-memo')
    }
    el('tip').hidden=true
    start(anchor)
  }
  document.addEventListener('contextmenu',pinpoint,true)
  document.addEventListener('pointerdown',e=>{
    if(picking&&e.button===0&&e.target.closest(pickable)&&!e.target.closest('.memo-pin')){
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  },true)
  document.addEventListener('click',e=>{if(picking)pinpoint(e)},true)
  document.addEventListener('selectionchange',()=>{
    excerpt=MemoAnchors.textSelection()
    quote.hidden=!excerpt||picking||!el('library').hidden
    if(!quote.hidden){
      quote.style.left=Math.max(6,Math.min(innerWidth-128,excerpt.rect.right-54))+'px'
      quote.style.top=Math.max(6,excerpt.rect.top-39)+'px'
    }
  })
  quote.onpointerdown=e=>e.preventDefault()
  quote.onclick=()=>{if(excerpt)add(null,excerpt)}
  window.addEventListener('scroll',()=>{quote.hidden=true},true)
  document.addEventListener('keydown',e=>{
    if(!el('library').hidden||document.querySelector('dialog[open]'))return
    if(e.key==='Escape'&&(picking||!rail.hidden)){
      e.preventDefault()
      e.stopImmediatePropagation()
      if(picking)pick(false)
      else if(editor){if(discard())render()}
      else close()
    }else if((e.ctrlKey||e.metaKey)&&e.altKey&&e.key.toLowerCase()==='m'&&!editor){
      e.preventDefault()
      e.stopImmediatePropagation()
      if(picking)pick(false)
      add(null,MemoAnchors.textSelection())
    }
  },true)
  el('modules').addEventListener('click',e=>{
    if(editor&&!discard()){e.stopImmediatePropagation();return}
    if(picking)pick(false)
    visible(false)
  },true)
  document.addEventListener('session-change',()=>{if(!rail.hidden&&!editor)render()})
  window.addEventListener('storage',e=>{
    if(db.managed||!e.key?.startsWith(db.prefix))return
    db.load()
    if(!rail.hidden&&!editor)render()
    else refresh()
  })
  refresh()
  function changeDataset(threads=[]){
    if(picking)pick(false)
    editor=selected=subset=excerpt=confirming=null
    visible(false)
    reset()
    list.replaceChildren()
    notify('')
    const project=Demo.projectId?{projectId:Demo.projectId,threads}:null
    db=store(project)
    legacy=project?JSON.parse(store().dump()):null
    refresh()
  }
  return {refresh,pick,reset:changeDataset,snapshot:()=>db.snapshot(),saved:()=>db.saved()}
})()

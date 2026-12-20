const Layout=(()=>{
  const leaf=(id)=>({tabs:[id],active:id})
  const split=(axis,ratio,a,b)=>({axis,ratio,a,b})
  const core=['main','review','report']
  const modes=['highlight','filter','independent','pin']
  const kinds=['clusters','details','relationships','analysis','rows']
  const owner=kind=>SocoBuiltins.find(m=>m.type==='tool'&&m.id===kind)?.owner
  const allowed=(view,kind)=>{
    if(view==='analysis')return SocoCatalog.some(m=>m.id===kind)
    if(kind==='rows')return view==='details'
    return kind===view?kinds.includes(view):owner(kind)===view
  }
  function restoreViews(views){
    const sessions=new Map()
    const moved=[]
    for(const [view,saved] of Object.entries(views||{})){
      if(!SocoBuiltins.some(m=>m.type==='view'&&m.key===view)||!valid(saved))continue
      if(view==='analysis'){
        for(const [id,c] of Object.entries(saved.extras)){
          if(owner(c.kind))moved.push({config:copy(c),hidden:saved.hidden.includes(id)})
        }
      }
      sessions.set(view,normalize(copy(saved),view))
    }
    for(const {config,hidden} of moved){
      const view=owner(config.kind)
      const l=sessions.get(view)||preset(view)
      const extras=Object.values(l.extras)
      if(extras.length>=12||extras.some(c=>c.kind===config.kind&&JSON.stringify(c.settings)===JSON.stringify(config.settings)))continue
      let n=1
      while(l.extras['p'+n])n++
      const id='p'+n
      l.extras[id]=config
      move(l,id,'main','top')
      if(hidden)minimize(l,id)
      sessions.set(view,l)
    }
    return sessions
  }
  const sides=['left','right','top','bottom','center']
  const copy=v=>JSON.parse(JSON.stringify(v))
  const leaves=t=>t?.tabs?[t]:t?[...leaves(t.a),...leaves(t.b)]:[]
  const ids=t=>leaves(t).flatMap(l=>l.tabs)
  const find=(t,id)=>leaves(t).find(l=>l.tabs.includes(id))
  const preset=(v,p='default')=>{
    const video=leaf('review'),chart=leaf('main'),stats=leaf('report')
    const wide=p==='wide',hasRows=v==='details'
    const left=split('y',hasRows?.65:.77,chart,stats)
    const panel=hasRows?split('y',.57,video,leaf('p1')):video
    const extras=hasRows?{p1:{kind:'rows',mode:'highlight',page:0}}:{}
    return {tree:split('x',wide?.72:.65,left,panel),extras,hidden:[],floating:{},compact:false}
  }
  function remove(t,id) {
    if(!t)return null
    if(t.tabs){
      t.tabs=t.tabs.filter(v=>v!==id)
      if(t.active===id)t.active=t.tabs[0]
      return t.tabs.length?t:null
    }
    t.a=remove(t.a,id)
    t.b=remove(t.b,id)
    return t.a&&t.b?t:t.a||t.b
  }
  function detach(l,id){
    l.tree=remove(l.tree,id)
    l.hidden=l.hidden.filter(k=>k!==id)
    delete l.floating[id]
  }
  function visible(l) {
    const off=new Set([...l.hidden,...Object.keys(l.floating)])
    function visit(t) {
      if(!t)return null
      if(t.tabs){
        const tabs=t.tabs.filter(id=>!off.has(id))
        if(!tabs.length)return null
        const i=t.tabs.indexOf(t.active)
        const active=t.tabs.slice(i).find(id=>!off.has(id))??tabs.at(-1)
        return {tabs,active}
      }
      const a=visit(t.a),b=visit(t.b)
      return a&&b?{axis:t.axis,ratio:t.ratio,a,b,owner:t}:a||b
    }
    return visit(l.tree)
  }
  function placeBeside(l,id,slot,side,ratio=.5){
    if(!l.tree){l.tree=leaf(id);return}
    const first=side==='left'||side==='top'
    const axis=['left','right'].includes(side)?'x':'y'
    const old={...slot}
    delete slot.tabs
    delete slot.active
    Object.assign(slot,split(axis,ratio,first?leaf(id):old,first?old:leaf(id)))
  }
  function move(l,id,to,side='right',position=false) {
    if(id===to||!sides.includes(side))return false
    if(to!=null&&!find(l.tree,to))return false
    detach(l,id)
    if(!l.tree){l.tree=leaf(id);return true}
    const slot=find(l.tree,to)||leaves(l.tree)[0]
    if(side==='center'){
      const idx=slot.tabs.indexOf(to)
      const at=position&&idx>=0?idx+Number(position==='after'):slot.tabs.length
      slot.tabs.splice(at,0,id)
      slot.active=id
    }else placeBeside(l,id,slot,side)
    return true
  }
  function normalize(l,view) {
    if(find(l.tree,'layers')||l.hidden.includes('layers')||l.floating.layers)detach(l,'layers')
    for(const [id,c] of Object.entries(l.extras)){
      if(allowed(view,c.kind))continue
      detach(l,id)
      delete l.extras[id]
    }
    if(view!=='analysis'){
      delete l.conditionsOpen
      delete l.dashboard
    }else{
      const fresh=preset('analysis'),seen=new Set()
      fresh.compact=l.compact
      if(l.overview===true)fresh.overview=true
      const selected=l.dashboard||(l.conditionsOpen?'soco.conditions':null)
      for(const [id,c] of Object.entries(l.extras)){
        if(seen.has(c.kind))continue
        seen.add(c.kind)
        fresh.extras[id]={kind:c.kind,mode:'highlight',page:0,settings:c.settings||{}}
        move(fresh,id,'main','center')
        if(l.hidden.includes(id))minimize(fresh,id)
      }
      if(selected==='soco.conditions'&&!seen.has(selected)){
        let n=1
        while(fresh.extras['p'+n])n++
        const id='p'+n
        fresh.extras[id]={kind:selected,mode:'highlight',page:0,settings:{}}
        move(fresh,id,'main','center')
      }
      if(selected==='soco.conditions'||seen.has(selected))fresh.dashboard=selected
      delete l.conditionsOpen
      delete l.dashboard
      return Object.assign(l,fresh)
    }
    const missing=[...new Set([...l.hidden,...Object.keys(l.floating)])].filter(id=>!find(l.tree,id))
    if(!missing.length)return l
    const regular=preset(view)
    const partners={main:'report',report:'main'}
    if(l.extras.p1?.kind==='rows')Object.assign(partners,{review:'p1',p1:'review'})
    for(const id of missing){
      if(!l.tree){l.tree=leaf(id);continue}
      const buddy=find(l.tree,partners[id])
      if(buddy){
        const ratio=['main','report'].includes(id)?regular.tree.a.ratio:.57
        placeBeside(l,id,buddy,['main','review'].includes(id)?'top':'bottom',ratio)
      }else if(core.includes(id)){
        const right=id==='review'
        l.tree=split('x',regular.tree.ratio,right?l.tree:leaf(id),right?leaf(id):l.tree)
      }else{
        const host=find(l.tree,'main')||leaves(l.tree)[0]
        host.tabs.push(id)
      }
    }
    return l
  }
  function minimize(l,id){
    if(find(l.tree,id)&&!l.hidden.includes(id))l.hidden.push(id)
  }
  function reveal(l,id,dock=false) {
    const slot=find(l.tree,id)
    if(!slot)return
    l.hidden=l.hidden.filter(k=>k!==id)
    if(dock)delete l.floating[id]
    if(!l.floating[id])slot.active=id
  }
  function separate(l,id,side) {
    const slot=find(visible(l),id)
    const to=slot?.tabs.find(k=>k!==id)
    return !!to&&side!=='center'&&move(l,id,to,side)
  }
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
  function splitRange(t,len,first,last,preferredFirst,preferredLast){
    const stacked=t.axis==='x'&&!t.horizontal
    const node=t.owner
    const min=Math.max(first,Math.ceil(len*.05))
    const max=Math.min(len-last,Math.floor(len*.95))
    const ratio=stacked?node.stackRatio??.5:node.ratio
    let cut=Math.round(len*ratio)
    if(stacked?node.stackRatio==null:!node.sized){
      cut=preferredFirst+preferredLast<=len?
        clamp(cut,preferredFirst,len-preferredLast):
        Math.round(len*preferredFirst/(preferredFirst+preferredLast))
    }
    cut=min<=max?clamp(cut,min,max):clamp(cut,first,len-last)
    return {node,stacked,axis:t.horizontal?'x':'y',len,min,max,cut}
  }
  function resize(d,value){
    const cut=clamp(Math.round(value),d.min,d.max)
    if(cut===d.cut)return false
    if(d.stacked)d.node.stackRatio=cut/d.len
    else{
      d.node.ratio=cut/d.len
      d.node.sized=true
    }
    return true
  }
  function plan(l,width,height,minimum) {
    const tiles=[],dividers=[],gap=10
    function measure(t){
      if(t.tabs){
        const {w,h,minW=210,minH=120}=minimum(t.tabs,width)
        return {...t,w,h,floor:w,minW:Math.min(minW,w),minH:Math.min(minH,h)}
      }
      const a=measure(t.a),b=measure(t.b)
      const floor=Math.max(a.floor,b.floor)
      const w=t.axis==='x'?a.w+b.w+gap:Math.max(a.w,b.w)
      return {...t,a,b,w,floor,minW:Math.max(a.minW,b.minW)}
    }
    function fit(t,w){
      if(t.tabs)return t.h
      const {a,b}=t
      t.horizontal=t.axis==='x'&&a.floor+b.floor+gap<=w
      if(t.horizontal){
        const fits=w>=t.w
        t.range=splitRange(t,w-gap,a.minW,b.minW,fits?a.w:a.floor,fits?b.w:b.floor)
        t.h=Math.max(fit(a,t.range.cut),fit(b,w-gap-t.range.cut))
        t.minH=Math.max(a.minH,b.minH)
      }else{
        t.h=fit(a,w)+fit(b,w)+gap
        t.minH=Math.min(t.h,a.minH+b.minH+gap+24)
      }
      return t.h
    }
    function draw(t,x,y,w,h,path){
      if(t.tabs){tiles.push({id:t.active,tabs:t.tabs,x,y,w,h});return}
      const horizontal=t.horizontal
      const range=t.range||splitRange(t,h-gap,t.a.minH,t.b.minH,t.a.h,t.b.h)
      const {len,cut,min,max}=range
      const after=cut+gap
      if(min<max)dividers.push({...range,path,
        x:x+(horizontal?cut:0),y:y+(horizontal?0:cut),w:horizontal?gap:w,h:horizontal?h:gap})
      draw(t.a,x,y,horizontal?cut:w,horizontal?h:cut,path+'a')
      draw(t.b,x+(horizontal?after:0),y+(horizontal?0:after),horizontal?len-cut:w,horizontal?h:len-cut,path+'b')
    }
    const shown=visible(l)
    if(shown){
      const root=measure(shown)
      height=Math.max(height,fit(root,width))
      draw(root,0,0,width,height,'')
    }else if(!Object.keys(l.floating).some(id=>!l.hidden.includes(id)))height=0
    return {tiles,dividers,height}
  }
  const legacyPhases=typeof Clips==='undefined'?['phase','rank']:['phase']
  const legacyOutcome=typeof Clips==='undefined'?v=>['move','x','y','state'].includes(v):Clips.valid
  function valid(l){
    if(!l||!Array.isArray(l.hidden)||!l.extras||!l.floating||typeof l.compact!=='boolean')return false
    if(l.dashboard!=null&&(typeof l.dashboard!=='string'||!/^soco\.[a-z][a-z0-9-]{0,48}$/.test(l.dashboard)))return false
    if(l.overview!=null&&typeof l.overview!=='boolean')return false
    if(l.conditionsOpen!=null&&typeof l.conditionsOpen!=='boolean')return false
    const keys=Object.keys(l.extras)
    if(keys.length>12||!keys.every(id=>/^p\d{1,4}$/.test(id)))return false
    for(const c of Object.values(l.extras)){
      const mod=typeof c.kind==='string'&&/^soco\.[a-z][a-z0-9-]{0,48}$/.test(c.kind)
      if((!kinds.includes(c.kind)&&!mod)||!modes.includes(c.mode))return false
      if(mod&&c.settings!=null&&(typeof c.settings!=='object'||Array.isArray(c.settings)||JSON.stringify(c.settings).length>16384))return false
      if(c.fixedRuns!=null&&(!Array.isArray(c.fixedRuns)||!c.fixedRuns.length||c.fixedRuns.length>2||c.fixedRuns.some(n=>!Number.isInteger(n)||!Demo.methods[n])))return false
      if(c.layer!=null&&!Object.keys(Demo.layers).includes(c.layer))return false
      if(c.mouse!=null&&!Demo.mice.includes(c.mouse)&&!(Demo.common&&c.mouse===0))return false
      if(c.pairIndex!=null&&(!Number.isInteger(c.pairIndex)||!Demo.pairs[c.pairIndex]&&!(Demo.common&&c.pairIndex===0)))return false
      if(c.method!=null&&(!Number.isInteger(c.method)||!Demo.methods[c.method]))return false
      if(c.code!=null&&(!Number.isInteger(c.code)||c.code<0||c.code>15))return false
      if(c.metric!=null&&!['x','y'].includes(c.metric)&&
        (typeof c.metric!=='string'||typeof Summary==='undefined'||!Object.values(Summary.measures).some(m=>Object.hasOwn(m,c.metric))))return false
      if(c.projection!=null&&!['measures','tsne'].includes(c.projection))return false
      if(c.chart!=null&&!['mean','median','points','hist'].includes(c.chart))return false
      if(c.relation!=null&&!['similarity','next','cross','distance'].includes(c.relation))return false
      if(c.relation==='cross'&&Object.keys(Demo.layers).length<2)return false
      if(c.pinned!=null&&(!Array.isArray(c.pinned)||c.pinned.length>Demo.data.length||c.pinned.some(i=>!Number.isInteger(i)||!Demo.data[i])))return false
      if(c.mode==='pin'&&!c.pinned)return false
      if(c.pinnedEdges!=null&&(c.mode!=='pin'||!Links.valid({scope:c.pinned,edgeScope:c.pinnedEdges})))return false
      if(c.period!=null&&(!Array.isArray(c.period)||c.period.length!==4||!c.period.every(v=>Number.isInteger(v)&&v>=0&&v<=Demo.duration)))return false
      if(c.phase!=null&&!legacyPhases.includes(c.phase))return false
      if(c.outcome!=null&&!legacyOutcome(c.outcome))return false
      if(c.rankPeriod!=null&&(!Array.isArray(c.rankPeriod)||c.rankPeriod.length!==2||!c.rankPeriod.every(v=>Number.isInteger(v)&&v>=0&&v<=Demo.duration)))return false
      if(c.page!=null&&(!Number.isInteger(c.page)||c.page<0))return false
    }
    const good=(t,depth)=>depth<20&&t&&(Array.isArray(t.tabs)?t.tabs.includes(t.active):
      ['x','y'].includes(t.axis)&&Number.isFinite(t.ratio)&&t.ratio>=.05&&t.ratio<=.95&&
      (t.sized==null||typeof t.sized==='boolean')&&
      (t.stackRatio==null||Number.isFinite(t.stackRatio)&&t.stackRatio>=.05&&t.stackRatio<=.95)&&
      good(t.a,depth+1)&&good(t.b,depth+1))
    if(l.tree!==null&&!good(l.tree,0))return false
    if(!Object.values(l.floating).every(r=>Array.isArray(r)&&r.length===4&&r.every(v=>Number.isFinite(v)&&Math.abs(v)<10000)))return false
    const docked=ids(l.tree),expected=[...core,...keys]
    if(docked.includes('layers'))expected.push('layers')
    const inactive=[...l.hidden,...Object.keys(l.floating)].filter(id=>id!=='layers')
    const owners=docked.length<expected.length?[...docked,...inactive]:docked
    return owners.length===expected.length&&expected.every(id=>owners.includes(id))&&
      new Set(l.hidden).size===l.hidden.length&&inactive.every(id=>expected.includes(id))
  }
  function template(l){
    const item=copy(l)
    for(const c of Object.values(item.extras)){
      delete c.pinned
      delete c.pinnedEdges
      delete c.fixedRuns
      delete c.phase
      delete c.outcome
      delete c.period
      delete c.rankPeriod
      delete c.code
      delete c.mouse
      delete c.pairIndex
      c.page=0
      if(c.mode==='pin')c.mode='highlight'
    }
    return item
  }
  return {core,modes,kinds,owner,allowed,restoreViews,sides,leaf,ids,leaves,find,move,detach,preset,valid,template,copy,visible,normalize,minimize,reveal,separate,plan,resize}
})()

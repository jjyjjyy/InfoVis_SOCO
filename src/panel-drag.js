const PanelDrag=(()=>{
  function zone(x,y){
    const edges=[x,1-x,y,1-y]
    const near=Math.min(...edges)
    if(near>=.30)return 'center'
    return ['left','right','top','bottom'][edges.indexOf(near)]
  }
  function bind(board,{layout,project,commit,focused}){
    const preview=document.createElement('div'),guide=document.createElement('div')
    preview.className='drop-preview'
    guide.className='drop-guide'
    guide.setAttribute('aria-hidden','true')
    const words={left:'Left',right:'Right',top:'Above',bottom:'Below',center:'Stack'}
    const labels={left:'Split left',right:'Split right',top:'Split above',bottom:'Split below',center:'Stack tabs'}
    guide.innerHTML=Object.entries(words).map(([k,v])=>`<span data-zone="${k}">${v}</span>`).join('')
    preview.hidden=guide.hidden=true
    document.body.append(guide,preview)
    let drag=null,blockClick=false
    function rect(el,x,y,w,h){
      Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
      el.hidden=false
    }
    function locate(x,y){
      const {id,startX,startY}=drag
      preview.classList.remove('insert')
      const l=layout()
      const host=board.getBoundingClientRect()
      const node=document.elementFromPoint(x,y)
      const tile=node?.closest('.tile')
      const tab=node?.closest('[data-tab]')
      guide.hidden=preview.hidden=true
      if(l.floating[id]&&!tab){
        const [left,top,w,h]=l.floating[id]
        const px=Math.max(0,Math.min(left+x-startX,host.width-Math.min(host.width,w)))
        const py=Math.max(0,Math.min(top+y-startY,host.height-Math.min(host.height,h)))
        rect(preview,host.left+px,host.top+py,Math.min(w,host.width),Math.min(h,host.height))
        preview.textContent='Move panel'
        return {id,box:[px,py,w,h]}
      }
      if(!tile||!board.contains(tile)||tile.classList.contains('floating'))return null
      const r=tile.getBoundingClientRect()
      const slot=Layout.find(Layout.visible(l),tile.dataset.tile)
      if(!slot)return null
      let to=tab?.dataset.tab||slot.active
      const header=!!node.closest('.tile-head')
      const top=tile.querySelector('.tile-head').getBoundingClientRect().bottom
      const side=header?'center':zone((x-r.left)/r.width,(y-top)/Math.max(1,r.bottom-top))
      let position=false
      if(tab){
        if(id===to)return null
        const box=tab.getBoundingClientRect()
        position=x<box.left+box.width/2?'before':'after'
        rect(preview,(position==='before'?box.left:box.right)-2,box.top,4,box.height)
        preview.classList.add('insert')
        preview.textContent=''
      }else{
        if(to===id)to=slot.tabs.find(k=>k!==id)
        if(!to)return null
        const same=slot.tabs.includes(id)
        if(!header){
          rect(guide,r.left,top,r.width,r.bottom-top)
          for(const hint of guide.children){
            hint.hidden=same&&hint.dataset.zone==='center'
            hint.classList.toggle('hot',hint.dataset.zone===side)
          }
        }
        if(same&&side==='center')return null
        const simulated={...l,tree:Layout.copy(l.tree),floating:{...l.floating}}
        Layout.move(simulated,id,to,side)
        const {tiles}=project(simulated)
        const box=tiles.find(t=>t.id===id)
        if(!box)return null
        const peer=tiles.find(t=>t.tabs.includes(to))
        const vertical=(side==='left'||side==='right')&&peer&&box.x===peer.x
        rect(preview,host.left+box.x,host.top+box.y,box.w,box.h)
        preview.classList.remove('insert')
        preview.textContent=vertical?(side==='left'?'Above | narrow view':'Below | narrow view'):labels[side]
      }
      return {id,to,side,position}
    }
    function finish(cancel=false){
      if(!drag)return
      const {moving,action,pointer}=drag
      drag=null
      if(board.hasPointerCapture(pointer))board.releasePointerCapture(pointer)
      preview.hidden=guide.hidden=true
      preview.classList.remove('insert')
      document.body.classList.remove('moving-panel')
      if(!moving)return
      blockClick=true
      setTimeout(()=>{blockClick=false},0)
      if(!cancel&&action)commit(action)
    }
    function move(e){
      if(!drag||e.pointerId!==drag.pointer)return
      if(!drag.moving){
        if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<6)return
        drag.moving=true
        document.body.classList.add('moving-panel')
        if(e.isTrusted)board.setPointerCapture(e.pointerId)
      }
      e.preventDefault()
      drag.action=locate(e.clientX,e.clientY)
    }
    board.addEventListener('pointerdown',e=>{
      if(drag||e.button!==0||e.isPrimary===false||focused())return
      const head=e.target.closest('.tile-head')
      if(!head||e.target.closest('select,input,button:not([data-tab])'))return
      const id=e.target.closest('[data-tab]')?.dataset.tab||head.closest('.tile').dataset.tile
      drag={id,pointer:e.pointerId,startX:e.clientX,startY:e.clientY}
    })
    document.addEventListener('pointermove',move,{passive:false})
    document.addEventListener('pointerup',e=>{
      if(!drag||e.pointerId!==drag.pointer)return
      if(drag.moving)drag.action=locate(e.clientX,e.clientY)
      finish()
    },true)
    document.addEventListener('click',e=>{
      if(blockClick&&e.isTrusted){e.stopImmediatePropagation();e.preventDefault()}
    },true)
    document.addEventListener('pointercancel',e=>{if(e.pointerId===drag?.pointer)finish(true)})
    board.addEventListener('lostpointercapture',e=>{if(e.target===board&&e.pointerId===drag?.pointer)finish(true)})
    window.addEventListener('blur',()=>finish(true))
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&drag){e.stopPropagation();finish(true)}
    },true)
    return {cancel:()=>finish(true),active:()=>!!drag?.moving}
  }
  return {zone,bind}
})()

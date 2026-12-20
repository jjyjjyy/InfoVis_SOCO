const PanelResize=(()=>{
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
  function bind(board,{layout,place,commit}){
    const targets=new WeakMap()
    let drag=null

    function divider(d){
      const {path,axis,len,min,max,cut,x,y,w,h}=d
      let line=board.querySelector(`[data-divider="d${path}"]`)
      if(!line){
        line=document.createElement('div')
        line.dataset.divider='d'+path
        line.tabIndex=0
        line.setAttribute('role','separator')
        line.title='Drag or use arrow keys to resize | Double-click to balance'
        line.classList.add('divider')
        board.append(line)
      }
      const horizontal=axis==='x'
      line.hidden=false
      line.classList.toggle('x',horizontal)
      line.classList.toggle('y',!horizontal)
      line.setAttribute('aria-orientation',horizontal?'vertical':'horizontal')
      line.setAttribute('aria-label',horizontal?'Panel width':'Panel height')
      line.setAttribute('aria-valuemin',Math.round(min*100/len))
      line.setAttribute('aria-valuemax',Math.round(max*100/len))
      line.setAttribute('aria-valuenow',Math.round(cut*100/len))
      line.setAttribute('aria-valuetext',cut+' px / '+(len-cut)+' px')
      Object.assign(line.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
      targets.set(line,d)
      return line
    }
    function floating(item,id,rect,title){
      let corner=item.querySelector('.resize-corner')
      if(!corner){
        corner=document.createElement('div')
        corner.tabIndex=0
        corner.className='resize-corner'
        corner.title='Drag or use arrow keys to resize'
        corner.setAttribute('role','group')
        item.append(corner)
      }
      corner.setAttribute('aria-label',`Resize ${title} with arrow keys, ${rect.w} by ${rect.h} pixels`)
      targets.set(corner,{id,...rect})
    }

    function move(handle,start,dx,dy){
      const current=targets.get(handle)
      if(start.id){
        const {id,x,y,w,h}=start
        const width=clamp(Math.round(w+dx),250,board.clientWidth-x)
        const height=clamp(Math.round(h+dy),190,board.clientHeight-y)
        if(width===current.w&&height===current.h)return false
        layout().floating[id]=[x,y,width,height]
      }else{
        if(current.node!==start.node||current.axis!==start.axis)return false
        if(!Layout.resize(current,start.cut+(start.axis==='x'?dx:dy)))return false
      }
      place()
      return true
    }
    function adjust(handle,dx,dy){
      const before=Layout.copy(layout())
      if(move(handle,targets.get(handle),dx,dy))commit(before)
    }
    function track(e){
      if(!drag||drag.pointer!==e.pointerId)return
      const {handle,start,x,y}=drag
      const dx=e.clientX-x,dy=e.clientY-y
      if(!drag.moved&&Math.max(Math.abs(dx),Math.abs(dy))<2)return
      if(move(handle,start,dx,dy))drag.moved=true
    }
    function finish(cancel=false){
      if(!drag)return
      const {handle,start,before,pointer,moved}=drag
      drag=null
      handle.classList.remove('sizing')
      if(handle.hasPointerCapture(pointer))handle.releasePointerCapture(pointer)
      if(!moved)return
      const current=targets.get(handle)
      const same=start.id?current.w===start.w&&current.h===start.h:current.cut===start.cut
      if(cancel||same){
        Object.assign(layout(),before)
        place()
      }else commit(before)
    }
    board.addEventListener('pointerdown',e=>{
      const handle=e.target,start=targets.get(handle)
      if(!start||drag||e.button!==0||e.isPrimary===false)return
      e.preventDefault()
      drag={pointer:e.pointerId,handle,start,x:e.clientX,y:e.clientY,before:Layout.copy(layout())}
      handle.focus({preventScroll:true})
      handle.classList.add('sizing')
      if(e.isTrusted)handle.setPointerCapture(e.pointerId)
    })
    document.addEventListener('pointermove',track)
    document.addEventListener('pointerup',e=>{
      if(e.pointerId!==drag?.pointer)return
      track(e)
      finish()
    },true)
    document.addEventListener('pointercancel',e=>{if(e.pointerId===drag?.pointer)finish(true)})
    board.addEventListener('lostpointercapture',e=>{if(e.target===drag?.handle&&e.pointerId===drag.pointer)finish(true)})
    window.addEventListener('blur',()=>finish(true))
    document.addEventListener('keydown',e=>{
      if(!drag||e.key!=='Escape')return
      e.preventDefault()
      e.stopPropagation()
      finish(true)
    },true)
    board.addEventListener('dblclick',e=>{
      const d=targets.get(e.target)
      if(d?.axis)adjust(e.target,d.len/2-d.cut,d.len/2-d.cut)
    })
    board.addEventListener('keydown',e=>{
      const d=targets.get(e.target)
      if(!d||drag)return
      const step=e.shiftKey?40:10
      const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}
      if(d.axis){
        delta.Home=[d.min-d.cut,d.min-d.cut]
        delta.End=[d.max-d.cut,d.max-d.cut]
      }
      if(!Object.hasOwn(delta,e.key))return
      e.preventDefault()
      e.stopPropagation()
      adjust(e.target,...delta[e.key])
    })
    return {divider,floating,cancel:()=>finish(true)}
  }
  return {bind}
})()

const Timeline=(()=>{
  function nearest(x,width,rows,selection,radius=8){
    if(!selection?.size||!rows.length||width<=0)return null
    const size=width/rows.length
    const start=Math.max(0,Math.ceil((x-radius)/size)-1)
    const end=Math.min(rows.length-1,Math.floor((x+radius)/size))
    let best=null,distance=Infinity
    for(let i=start;i<=end;i++){
      const d=Math.abs(x-(i+.5)*size)
      if(d<distance&&selection.has(rows[i].id)){
        best=rows[i]
        distance=d
      }
    }
    return best
  }

  function pixels(items,width){
    if(!width||width>=items.length)return items
    const bins=new Array(width)
    items.forEach((item,i)=>{
      const pos=Math.floor((i+.5)*width/items.length)
      if(!bins[pos]||item[1]>bins[pos][1])bins[pos]=item
    })
    return bins
  }

  function bind(input,track,guide,step,seek){
    let rows=[],selection=null,pointer=null
    const hide=()=>{guide.hidden=true}
    function point(e,commit){
      const {left,width}=track.getBoundingClientRect()
      if(!width)return
      const x=Math.max(0,Math.min(width,e.clientX-left))
      const radius=e.pointerType==='touch'?14:8
      const timed=rows[0]?.a!=null
      let row=null
      if(!e.altKey&&timed&&selection?.size){
        let best=radius+1e-6
        for(const r of rows)if(!r.missing&&selection.has(r.id)){
          const d=Math.abs(x-(r.a+r.b)*width/(2*input.max))
          if(d<best){best=d;row=r}
        }
      }else if(!e.altKey&&!timed)row=nearest(x,width,rows,selection,radius)
      if(row){
        guide.style.setProperty('--snap',(timed?50*(row.a+row.b)/input.max:100*(row.i+.5)/rows.length)+'%')
        guide.firstElementChild.textContent='Selected | '+(row.a??row.i*step)+'-'+(row.b??(row.i+1)*step)+' s'
        guide.hidden=false
      }else hide()
      if(!commit)return
      const raw=timed?x/width*input.max:Math.round(x/width*rows.length*step*10)/10
      seek(row?(timed?(row.a+row.b)/2:(row.i+.5)*step):raw,row?.id)
    }
    input.oninput=()=>{hide();seek(input.valueAsNumber)}
    input.onpointerdown=e=>{
      if(!selection||pointer!=null||e.button!==0)return
      e.preventDefault()
      input.focus({preventScroll:true})
      input.setPointerCapture(e.pointerId)
      pointer=e.pointerId
      point(e,true)
    }
    input.onpointermove=e=>{
      if(!selection||pointer!=null&&pointer!==e.pointerId)return
      point(e,pointer===e.pointerId)
    }
    input.onpointerup=input.onpointercancel=input.onlostpointercapture=e=>{
      if(pointer!==e.pointerId)return
      pointer=null
      hide()
    }
    input.onpointerleave=input.onblur=input.onkeydown=hide
    return (local,chosen)=>{
      const next=chosen?.size&&local.some(r=>chosen.has(r.id))?chosen:null
      if(selection!==next||rows[0]?.ep!==local[0]?.ep)hide()
      rows=local
      selection=next
    }
  }
  return {nearest,pixels,bind}
})()

const Navigation=(()=>{
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
  function viewport(ctx,base,key,pointPlot){
    const current=key==='tsne'?ctx.tsneRange||base:key==='clusters'?ctx.domains:ctx.viewRange?.key===key?ctx.viewRange.domains:base
    return {key,base,domains:current,pointPlot}
  }
  function set(ctx,plot,ranges){
    if(plot.key==='tsne'){
      ctx.tsneRange=ranges
      ctx.tsneCentral=false
    }else if(plot.key==='clusters'){
      ctx.domains=ranges||plot.base
      ctx.focusScale=false
    }else ctx.viewRange=ranges?{key:plot.key,domains:ranges}:null
  }
  function stretch([a,b],pivot,factor){
    const center=a+pivot*(b-a)
    return [center+(a-center)*factor,center+(b-center)*factor]
  }
  function change(plot,start,end,kind,axis=null,factor=1){
    const ranges={}
    for(const name of Object.keys(plot.domains)){
      const vertical=name==='y'
      const [a,b]=plot.domains[name]
      const width=b-a
      const total=plot.base[name][1]-plot.base[name][0]
      const fraction=p=>vertical?1-(p[1]-plot.top)/plot.height:(p[0]-plot.left)/plot.width
      const first=clamp(fraction(start),0,1)
      const last=fraction(end)
      let next=[a,b]
      if(!axis||axis===name){
        if(kind==='zoom'){
          const stop=clamp(last,0,1)
          if(Math.abs(first-stop)*(vertical?plot.height:plot.width)>4)
            next=[a+Math.min(first,stop)*width,a+Math.max(first,stop)*width]
        }else if(kind==='scale'){
          next=stretch(next,first,factor)
        }else{
          const shift=(first-last)*width
          next=[a+(kind==='axis'&&first>.75?0:shift),b+(kind==='axis'&&first<.25?0:shift)]
        }
      }
      const span=next[1]-next[0]
      ranges[name]=span>=total/1000 && span<=total*50?next:[a,b]
    }
    return ranges
  }
  function contains(poly,x,y){
    let inside=false
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [ax,ay]=poly[j],[bx,by]=poly[i]
      const u=(x-ax)*(by-ay)-(y-ay)*(bx-ax)
      if(Math.abs(u)<1e-7 && (x-ax)*(x-bx)<=0 && (y-ay)*(y-by)<=0)return true
      if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside
    }
    return inside
  }
  function motion(event,box,mode){
    const samples=mode==='lasso'?event.getCoalescedEvents?.():null
    return (samples?.length?samples:[event]).map(p=>[p.clientX-box.left,p.clientY-box.top])
  }

  function hit(points,vertices,lasso){
    if(vertices.length<(lasso?3:2))return []
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
    for(const [x,y] of vertices){
      x0=Math.min(x0,x)
      x1=Math.max(x1,x)
      y0=Math.min(y0,y)
      y1=Math.max(y1,y)
    }
    if(x1-x0<2||y1-y0<2)return []
    return points.filter(p=>p.x>=x0&&p.x<=x1&&p.y>=y0&&p.y<=y1&&(!lasso||contains(vertices,p.x,p.y))).map(p=>p.id)
  }
  function controls(node,view,apply){
    node.className='plot-tools'
    const modes={points:'box',value:'zoom',matrix:'pointer'}
    function kind(){
      const plot=view()
      return !plot?'matrix':plot.pointPlot?'points':'value'
    }
    const verticalOnly=()=>!!view()?.domains.y&&!view().domains.x
    const mode=()=>modes[kind()]
    function supports(cmd){
      if(cmd==='pointer')return true
      if(cmd==='box'||cmd==='lasso')return kind()==='points'
      return ['pan','zoom','in','out','reset'].includes(cmd)&&!!view()
    }
    function sync(){
      const type=kind()
      if(node.dataset.axes!==type){
        node.dataset.axes=type
        node.hidden=type==='matrix'
      }
      const host=node.parentElement
      if(host.dataset.gestureMode!==mode())host.dataset.gestureMode=mode()
    }
    function run(cmd){
      if(!supports(cmd))return
      if(cmd==='reset')return apply(null)
      if(cmd==='in'||cmd==='out'){
        const p=view()
        const center=[p.left+p.width/2,p.top+p.height/2]
        return apply(change(p,center,center,'scale',null,cmd==='in'?.7:1/.7))
      }
      modes[kind()]=cmd
      sync()
    }
    node.navigation={sync,run,supports,mode,kind,verticalOnly}
    return node.navigation
  }
  return {viewport,set,change,motion,hit,controls,clamp}
})()

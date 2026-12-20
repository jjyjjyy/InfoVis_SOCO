const Recording=(()=>{
  const src=window.SocoDataset
  if(!src)return null
  if(!Number.isInteger(src.seconds)||!src.recordings?.length||!(src.fps>0))throw Error('Invalid recording metadata.')
  const {seconds:count,recordings,fps}=src
  if(src.profile==='clips'&&(recordings.length!==2||recordings.some(r=>r.frames!==count*fps)))
    throw Error('Two equally long recordings are required for clip comparison.')
  const unpack=(str,Type)=>new Type(Uint8Array.from(atob(str),c=>c.charCodeAt(0)).buffer)
  const pairs=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]]
  const mice=[0,1,2,3]
  const methods=[['ST-GCN','Ordered pose sequences'],['Window summary','K-means on six features per second']]
  const hasGaussian=Object.values(src.gaussian||{}).some(v=>v?.labels)
  if(hasGaussian)methods.push(['Gaussian mixture','Each second classified independently from six features'],
    ['Temporal HMM','Same Gaussian states, with transitions learned within recordings'])
  const layers={}
  const fields={
    individual:['Speed (BL/s)','Turn rate (deg/s)'],
    pair:['Pair distance (BL)','Closing speed (BL/s)'],
    group:['Group spread (BL)','Mean speed (BL/s)']
  }
  const columns={}
  for(const key of Object.keys(fields)) {
    const v=src.layers?.[key]??(key==='individual'?src.layers?.solo:null)
    const packed=v?.features||v?.xy
    if(!v?.labels||!v.extent||!v.k||!v.ranges||!packed)continue
    const width=v.features?6:2
    const name=key[0].toUpperCase()+key.slice(1)
    const extent=unpack(v.extent,Float32Array),values=unpack(packed,Float32Array),labels=unpack(v.labels,Uint8Array)
    const added=src.gaussian?.[key]??(key==='individual'?src.gaussian?.solo:null)
    const extra=added?.labels?unpack(added.labels,Uint8Array):null
    const size=count*recordings.length*({individual:mice.length,pair:pairs.length,group:1})[key]
    if(!size||values.length!==size*width||extent.length!==size||labels.length!==size*2||hasGaussian&&extra?.length!==size*2){
      console.warn('Incomplete observations for '+key)
      continue
    }
    const coords=src.id&&window.BehaviallTSNE?.id===src.id&&window.BehaviallTSNE.layers?.[key]
    const map=coords?unpack(coords,Float32Array):null
    const tsne=map?.length===size*2&&map.every(Number.isFinite)
    const bounds=i=>[Math.min(0,Math.floor(v.ranges[0][i])),Math.ceil(v.ranges[1][i]*1.02)]
    layers[key]={title:name,tsne,names:Array.from({length:v.k},(_,i)=>name[0]+String(i+1).padStart(2,'0')),
      axes:fields[key],x:bounds(0),y:bounds(1),moving:v.moving?.[0]??[],activity:v.moving,augmented:v.augmented,
      stability:[v.ari,null,...(added?.stability||[])],
      comparisons:added?.pairs||(v.overlap==null?{}:{'0-1':{agreement:v.overlap}})}
    const metrics=Object.entries(v.metrics||{}).map(([field,packed])=>{
      const values=unpack(packed,Float32Array)
      if(values.length!==size)throw Error('Invalid measure '+key+'.'+field)
      return [field,values]
    })
    columns[key]=i=>{
      const states=[labels[i*2],labels[i*2+1]]
      if(extra)states.push(extra[i*2],extra[i*2+1])
      const features=values.subarray(i*width,(i+1)*width)
      const measures={}
      for(const [field,col] of metrics)measures[field]=col[i]
      return {tsne:tsne?map.subarray(i*2,i*2+2):null,metrics:measures,extent:extent[i],x:features[0],y:features[1],features,states}
    }
  }
  const data=Array.from({length:count*recordings.length},(_,id)=>({
    id,ep:Math.floor(id/count),i:id%count,
    mice:columns.individual&&mice.map(i=>columns.individual(id*mice.length+i)),
    pairs:columns.pair&&pairs.map((_,i)=>columns.pair(id*pairs.length+i)),
    group:columns.group?.(id)
  }))
  const frame=t=>Math.min(count*fps-1,Math.max(0,Math.floor(t*fps+1e-5)))
  const cache=new Map(), pending=new Set(), failed=new Set()
  function pose(name,value) {
    const data=unpack(value,Int16Array)
    if(data.length!==count*fps*4*6*2)throw Error('Incomplete skeleton track')
    cache.set(name,data)
    if(cache.size>3)cache.delete(cache.keys().next().value)
  }
  function get(ep) {
    const name=recordings[ep].name
    if(!cache.has(name)&&!pending.has(name)&&!failed.has(name)){
      pending.add(name)
      const script=document.createElement('script')
      script.src=`${src.poseFolder}/${name}.js`
      script.onerror=script.onload=()=>{
        if(!cache.has(name))failed.add(name)
        pending.delete(name)
        script.remove()
        document.dispatchEvent(new CustomEvent('pose-ready',{detail:ep}))
      }
      document.head.append(script)
    }
    return cache.get(name)
  }
  function joints(ep,t,id){
    const values=get(ep)
    if(!values)return null
    const offset=(t*4+id)*12
    return Array.from({length:6},(_,i)=>[values[offset+2*i]/10000,values[offset+2*i+1]/10000])
  }
  function scene(ctx,t) {
    const ep=ctx.ep,rec=recordings[ep],f=frame(t)
    if(!get(ep))return `<span class="loading-pose">${failed.has(rec.name)?'Skeleton data unavailable':'Loading skeleton...'}</span>`
    const box=ClipVideo.bounds(ep)
    const [left,top,right,bottom]=box||[110/720,20/540,610/720,520/540]
    const xy=([x,y])=>[720*(left+(right-left)*x),540*(top+(bottom-top)*y)]
    const colors=Charts.palette('animals')
    const subjects=ctx.layer==='individual'?[ctx.mouse]:ctx.layer==='pair'?pairs[ctx.pairIndex]:mice
    const parts=mice.map(i=>{
      const nodes=joints(ep,f,i).map(xy)
      const color=colors[i],active=subjects.includes(i)
      const path=[]
      if(ctx.trail)for(let j=Math.max(0,f-3*fps);j<=f;j+=3)path.push(xy(joints(ep,j,i)[1]))
      const [x,y]=nodes[1]
      const bones=[0,2,4,3,0,4,1,5].map(n=>nodes[n]).join(' ')
      return `<g opacity="${active?1:.62}" stroke-linejoin="round" fill="none">
        <polyline points="${path.join(' ')}" stroke="${color}" stroke-width="3" opacity=".6"/>
        <polyline points="${bones}" stroke="white" stroke-width="7"/>
        <polyline points="${bones}" stroke="${color}" stroke-width="4"/>
        ${nodes.map(([a,b],j)=>`<circle cx="${a}" cy="${b}" r="${j===0?6:4}" fill="${color}" stroke="white" stroke-width="1.8"/>`).join('')}
        <text x="${Math.min(677,Math.max(40,x))}" y="${Math.max(26,y-27)}" text-anchor="middle" font-size="21" font-weight="700" paint-order="stroke" stroke="white" stroke-width="6" fill="${color}">${subjectName(i)}</text></g>`
    })
    return `<svg viewBox="0 0 720 540" aria-label="Tracked skeletons at frame ${f+rec.offset}">${box?'':'<rect x="110" y="20" width="500" height="500" rx="4" fill="var(--panel-head)" stroke="var(--control-edge)" stroke-width="3"/>'}${parts.join('')}</svg>`
  }
  return {data,id:src.id,title:src.title,profile:src.profile,subjects:src.subjects,episodes:recordings.length,recordings,real:true,count,fps,step:1,duration:count,rank:(_,i)=>i+1,
    methods,pairs,mice,layers,frame,pose,joints,scene}
})()

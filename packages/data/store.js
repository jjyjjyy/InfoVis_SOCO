const SocoData=(()=>{
  const descriptors={
    individual:['speed:BL/s','turn_rate:deg/s','displacement:BL','movement_extent:BL','body_length:BL','body_length_sd:BL'],
    pair:['distance:BL','closing_speed:BL/s','distance_sd:BL','faster_speed:BL/s','slower_speed:BL/s','alignment:index'],
    group:['spread:BL','mean_speed:BL/s','speed_sd:BL/s','spread_change:BL','closest_distance:BL','farthest_distance:BL']
  }
  const extra={distance_traveled:'BL',max_speed:'BL/s',jitter:'% BL',mean_speed:'BL/s',speed_sd:'BL/s'}
  const fields=Object.fromEntries(Object.entries(descriptors).map(([layer,defs])=>
    [layer,{...extra,...Object.fromEntries(defs.map(s=>s.split(':')))}]))
  const titles={speed_sd:'Speed SD',distance_sd:'Separation SD',body_length_sd:'Body length SD',
    faster_speed:'Faster member speed',slower_speed:'Slower member speed',alignment:'Movement-weighted alignment',
    closest_distance:'Closest pair distance',farthest_distance:'Farthest pair distance'}
  function measures(source,layer){
    const row=source.data[0]
    const sample=layer==='group'?row.group:layer==='individual'?row.mice[0]:row.pairs[0]
    const [x,y]=source.layers[layer].axes
    const labels={x,y}
    for(const key of Object.keys(sample.metrics||{})){
      const unit=fields[layer][key]
      if(!unit)throw Error('Unknown measure '+layer+'.'+key)
      let title=titles[key]||key[0].toUpperCase()+key.slice(1).replaceAll('_',' ')
      if(layer!=='individual'&&['jitter','distance_traveled'].includes(key))title='Mean '+title.toLowerCase()
      if(layer==='group'&&key==='speed_sd')title='Between-mouse speed SD'
      labels[key]=title+' ('+unit+')'
    }
    if(sample.extent!=null)labels.extent='Movement extent (BL)'
    return labels
  }
  const us=t=>Math.round(t*1e6)
  const overlap=(a,b)=>a.recording_id===b.recording_id&&a.entity_id===b.entity_id?
    Math.max(0,Math.min(a.end_us,b.end_us)-Math.max(a.start_us,b.start_us)):0
  function create(source,tracks,id){
    const {count,step,episodes,mice,pairs,data}=source
    const sample=(r,layer,index)=>layer==='group'?r.group:layer==='individual'?r.mice[index]:r.pairs[index]
    const sets={}
    if(source.layers.individual)sets.individual=mice.map(i=>[i])
    if(source.layers.pair)sets.pair=pairs
    if(source.layers.group)sets.group=[mice]
    const runs=source.methods.map(([name,description],i)=>({run_id:id+'/'+(source.real?['stgcn','kmeans','gmm','hmm']:['rules','smoothed','ordered'])[i],name,description,window_us:us(step)}))
    const recordings=Array.from({length:episodes},(_,ep)=>{
      const r=source.recordings?.[ep]
      return {recording_id:id+'/'+(r?.name||'r'+ep),name:r?.name||'Recording '+(ep+1),
        origin_us:us(r?.start??(r?.offset||0)/tracks.fps),duration_us:us(source.duration),fps:tracks.fps}
    })
    const features={}
    for(const layer of Object.keys(sets)){
      const raw=sample(data[0],layer,0)
      features[layer]=descriptors[layer].slice(0,raw.features?.length||2).map((def,index)=>{
        const [slug,unit]=def.split(':')
        return {feature_id:layer+'.'+slug,unit,index}
      })
      if(raw.extent!=null&&!features[layer].some(f=>f.feature_id.endsWith('.movement_extent')))
        features[layer].push({feature_id:layer+'.movement_extent',unit:'BL',index:-1})
      for(const key of Object.keys(raw.metrics||{})){
        const feature_id=layer+'.'+key
        if(!features[layer].some(f=>f.feature_id===feature_id))
          features[layer].push({feature_id,unit:fields[layer][key],index:key})
      }
    }
    const getValue=(a,i)=>typeof i==='string'?a.metrics[i]:i<0?a.extent:a.features?.[i]??(i?a.y:a.x)
    const members=(layer,n)=>sets[layer][n]
    const entity=(ep,l,n)=>recordings[ep].recording_id+'/'+l+'/'+members(l,n).join('-')
    const windows=data.map((r,k)=>{
      if(k!==r.id||k!==r.ep*count+r.i)throw Error('Window order mismatch')
      const rec=recordings[r.ep]
      const start_us=rec.origin_us+us(r.i*step),end_us=rec.origin_us+us((r.i+1)*step)
      return {id:k,ep:r.ep,recording_id:rec.recording_id,start_us,end_us,time_key:rec.recording_id+'@'+start_us+'-'+end_us}
    })
    const byKey=new Map(windows.map(t=>[t.time_key,t.id]))
    function observation(k,layer,n){
      const w=windows[k],entity_id=entity(w.ep,layer,n),row=sample(data[k],layer,n)
      return {...w,tsne:row.tsne,recording_name:recordings[w.ep].name,observation_id:entity_id+'@'+w.start_us+'-'+w.end_us,layer,entity_id,
        features:Object.fromEntries(features[layer].map(f=>[f.feature_id,getValue(row,f.index)])),
        states:Object.fromEntries(runs.map((run,i)=>[run.run_id,row.states[i]]))}
    }
    function query({layer,index=0,ids,ep,start_us=-Infinity,end_us=Infinity}){
      if(!Object.hasOwn(sets,layer)||!Number.isInteger(index)||!members(layer,index))throw Error('Unknown entity')
      return Array.from(ids??windows.keys()).filter(k=>{
        const w=windows[k]
        return w&&(ep==null||ep===w.ep)&&w.end_us>start_us&&w.start_us<end_us
      }).map(k=>observation(k,layer,index))
    }
    function position(k,layer,index){
      const {ep,i}=data[k],frame=tracks.frame((i+.5)*step),ids=members(layer,index)
      const coords=ids.map(mouse=>{
        if(source.real)return source.joints(ep,frame,mouse)?.[1]
        const p=tracks.frames[ep][frame][mouse]
        return [p.x/10,p.y/7]
      })
      return coords.every(p=>p?.every(Number.isFinite))?[0,1].map(j=>coords.reduce((a,p)=>a+p[j],0)/coords.length):null
    }
    const capabilities=['observations','cluster_assignments','features','pose',...(source.profile==='clips'?[]:['video'])]
    const metadata={id,schema:1,recordings,features,runs,capabilities,step,episodes,count,sets}
    return {metadata,windows,observation,query,position,entity,sample,resolve:key=>byKey.get(key)}
  }
  return {create,overlap,measures}
})()
if(typeof module!=='undefined')module.exports=SocoData

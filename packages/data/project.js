const StudyProject=(()=>{
  const D=typeof module==='undefined'?BehaviorData:require('./observations')
  const {sample,compile}=typeof module==='undefined'?ObservationWindows:require('./windows')
  const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const sort=new Intl.Collator('en',{numeric:true}).compare
  const seconds=v=>v/1e6
  const title=v=>v.charAt(0).toUpperCase()+v.slice(1).replaceAll('_',' ')
  const axes=['embedding_x','embedding_y']
  function extent(values){
    let lo=Infinity,hi=-Infinity
    for(const value of values)if(Number.isFinite(value)){lo=Math.min(lo,value);hi=Math.max(hi,value)}
    if(!Number.isFinite(lo))return [0,1]
    const pad=(hi-lo)*.03||Math.max(1,Math.abs(lo)*.05)
    return [lo-pad,hi+pad]
  }
  function signature(data){
    let a=2166136261,b=16777619
    function add(s){
      for(let i=0;i<s.length;i++){
        a=Math.imul(a^s.charCodeAt(i),16777619)
        b=Math.imul(b^s.charCodeAt(i),2246822507)
      }
    }
    add(JSON.stringify([...data.units]))
    add(JSON.stringify(data.recordings))
    for(const r of data.rows){
      add(JSON.stringify([r.id,r.run,r.state,r.v]))
      if(r.tsne)add(JSON.stringify(r.tsne))
    }
    return 'table-'+(a>>>0).toString(36)+'-'+(b>>>0).toString(36)
  }
  const entity=r=>{
    const prefix=r.rec+'/'+r.layer+'/'
    return r.entity.startsWith(prefix)?r.entity.slice(prefix.length):r.entity
  }
  function describe(layer,rows,table,runs,dictionary){
    const entities=D.unique(rows.map(entity)).sort(sort)
    const stateIds=D.unique(rows.map(r=>r.state)).sort(sort)
    const methods=D.unique(rows.map(r=>runs.indexOf(r.run))).sort((a,b)=>a-b)
    const available=new Set()
    for(const r of rows)for(const [k,v] of Object.entries(r.v))if(Number.isFinite(v))available.add(k)
    const fields=[...table.units.keys()].filter(k=>available.has(k))
    const coords=axes.every(k=>rows.some(r=>Number.isFinite(r.v[k])))?axes:fields.slice(0,2)
    const cols=D.unique([...coords,...fields])
    const features=cols.map((col,index)=>{
      const def=dictionary?.features[layer]?.find(f=>f.feature_id===col)
      const unit=table.units.get(col)||def?.unit||''
      const label=col.startsWith(layer+'.')?col.slice(layer.length+1):col
      const key=index===0?'x':index===1?'y':typeof def?.index==='string'?def.index:'m'+index
      return {feature_id:col,unit,index,key,label:safe(title(label))+' ('+safe(unit||'value')+')'}
    })
    const times=['Window start (s)','Duration (s)']
    const measures=Object.fromEntries(features.map(f=>[f.key,f.label]))
    if(!features.length)measures.x=times[1]
    if(!measures.y)measures.y=times[0]
    if(features.length)measures.length_s=times[1]
    const dimensions=cols.slice(0,2).map(k=>extent(rows.map(r=>r.v[k])))
    const fallback=extent(rows.map(r=>seconds(r.a)))
    const runNames=new Map(methods.map(i=>[i,new Set(rows.filter(r=>r.run===runs[i]).map(r=>r.state))]))
    const tsne=rows.every(r=>r.tsne?.length===2)
    return {title:title(layer),tsne,entities,features,methods,stateIds,names:stateIds.map(safe),runNames,measures,
      axes:[measures.x,measures.y],x:dimensions[0]||extent(rows.map(r=>seconds(r.b-r.a))),y:dimensions[1]||fallback,
      columns:cols,numeric:fields.length,spatial:rows.some(r=>[r.v.pos_x,r.v.pos_y].every(v=>v>=0&&v<=1&&Number.isFinite(v)))}
  }
  function values(r,layer){
    const length_s=seconds(r.b-r.a)
    const features=layer.columns.map(k=>r.v[k])
    const metrics={length_s}
    for(const c of layer.features)metrics[c.key]=r.v[c.feature_id]
    const x=layer.numeric?features[0]:length_s,y=layer.numeric>1?features[1]:seconds(r.a)
    return {x,y,features,metrics,extent:r.v.movement_extent??r.v[r.layer+'.movement_extent']}
  }
  function create(table,titleText,dictionary){
    const id=signature(table)
    const runs=D.unique(table.rows.slice().sort((a,b)=>a.line-b.line).map(r=>r.run))
    const methods=runs.map(v=>[safe(dictionary?.runs.find(t=>t.run_id===v)?.name||v),v])
    const layers={},sets={},features={}
    for(const key of D.layers){
      const rows=table.rows.filter(r=>r.layer===key)
      if(!rows.length)continue
      const layer=layers[key]=describe(key,rows,table,runs,dictionary)
      sets[key]=layer.entities.map((v,i)=>[i])
      features[key]=layer.features.length?layer.features:[{feature_id:'duration_s',unit:'s',index:0,key:'x',label:'Duration (s)'}]
    }
    const recordings=table.recordings.map((rec,ep)=>({...rec,ep,name:safe(rec.recording_id),title:rec.recording_id,
      fps:30,duration:seconds(rec.duration_us),windows:[]}))
    const lookup=new Map(recordings.map(rec=>[rec.recording_id,rec]))
    const rowsByTime=new Map()
    const data=[]
    for(const r of table.rows){
      const rec=lookup.get(r.rec)
      let w=rowsByTime.get(r.time)
      if(!w){
        w={ep:rec.ep,a:seconds(r.a),b:seconds(r.b),start_us:rec.origin_us+r.a,end_us:rec.origin_us+r.b,
          recording_id:r.rec,time_key:r.time,mice:[],pairs:[],groups:[]}
        rowsByTime.set(r.time,w)
        rec.windows.push(w)
      }
      const layer=layers[r.layer],slot=layer.entities.indexOf(entity(r)),run=runs.indexOf(r.run)
      const bucket=r.layer==='individual'?w.mice:r.layer==='pair'?w.pairs:w.groups
      let point=bucket[slot]
      if(!point)point=bucket[slot]={states:[],sources:[],samples:[],tsne:r.tsne}
      point.states[run]=layer.stateIds.indexOf(r.state)
      point.sources[run]=r
      point.samples[run]=values(r,layer)
    }
    let duration=0,count=0
    for(const rec of recordings){
      rec.first=data.length
      rec.windows.sort((a,b)=>a.a-b.a||a.b-b.b)
      for(const [i,w] of rec.windows.entries()){
        w.i=i
        w.id=data.length
        for(const bucket of [w.mice,w.pairs,w.groups])for(const point of bucket)if(point){
          for(const r of point.sources)if(r)r.win=w.id
        }
        data.push(w)
      }
      duration=Math.max(duration,rec.duration)
      count=Math.max(count,rec.windows.length)
    }
    const step=data[0].b-data[0].a
    const regular=data.every(w=>Math.abs((w.b-w.a)-step)<1e-6)
    for(const rec of recordings){
      rec.slots={}
      for(const [k,layer] of Object.entries(layers)){
        rec.slots[k]=layer.entities.map(()=>new Set())
        for(const w of rec.windows){
          const list=k==='individual'?w.mice:k==='pair'?w.pairs:w.groups
          list.forEach((point,i)=>point.states.forEach((code,j)=>rec.slots[k][i].add(j)))
        }
      }
    }
    const members=layers.individual?.entities||[]
    const pairs=(layers.pair?.entities||[]).map((name,i)=>[i])
    const source={id,title:titleText,table,profile:'common',real:true,common:true,recordings,episodes:recordings.length,
      layers,methods,pairs,mice:members.map((_,i)=>i),subjects:members.map(safe),fps:30,step,count,duration,data,groupIndex:0,
      regular,media:new Map(),frame:t=>Math.max(0,Math.floor(t*30)),timeIndex:rowsByTime,
      scene:(ctx,t)=>StudyReview.scene(ctx,t),entityNames:key=>layers[key].entities.map(safe)}
    const at=(ep,k,i)=>sample(recordings[ep].windows.find(w=>sample(w,k,i))||{mice:[],pairs:[],groups:[]},k,i)?.sources.find(Boolean)?.entity
    const entityId=(ep,k,i)=>at(ep,k,i)??layers[k].entities[i]
    function observation(n,k,i){
      const w=data[n],point=sample(w,k,i)
      if(!point)return null
      const r=point.sources.find(Boolean)
      return {id:n,ep:w.ep,tsne:point.tsne,time_key:w.time_key,recording_id:r.rec,recording_name:safe(r.rec),start_us:w.start_us,end_us:w.end_us,
        layer:k,entity_id:r.entity,observation_id:r.id,features:layers[k].numeric?r.v:{duration_s:seconds(r.b-r.a)},states:Object.fromEntries(runs.map((v,j)=>[v,point.states[j]]))}
    }
    function query({layer,index=0,ids,ep,start_us=-Infinity,end_us=Infinity}){
      const result=[]
      for(const n of ids??data.keys()){
        const w=data[n]
        if(!w||ep!=null&&w.ep!==ep||w.end_us<=start_us||w.start_us>=end_us)continue
        const row=observation(n,layer,index)
        if(row)result.push(row)
      }
      return result
    }
    function position(n,k,i){
      const v=sample(data[n],k,i)?.sources.find(Boolean)?.v
      return Number.isFinite(v?.pos_x)&&Number.isFinite(v?.pos_y)?[v.pos_x,v.pos_y]:source.media.get(data[n].ep)?.position?.(data[n],k,i)??null
    }
    const capabilities=['observations','cluster_assignments','features']
    if(Object.values(layers).some(l=>l.spatial))capabilities.push('pose')
    const metadata={id,schema:1,features,sets,capabilities,episodes:recordings.length,count,step:regular?step:'variable',
      recordings:recordings.map(({recording_id,name,origin_us,duration_us,fps})=>({recording_id,name,origin_us,duration_us,fps})),
      runs:runs.map((run_id,i)=>({run_id,name:methods[i][0],description:methods[i][1],window_us:regular?D.us(step):null}))}
    source.store={metadata,windows:data,sample,position,query,observation,entity:entityId,resolve:key=>rowsByTime.get(key)?.id}
    return source
  }
  function at(rows,t){
    let a=0,b=rows.length
    while(a<b){
      const m=(a+b)>>1
      if(rows[m].a<=t)a=m+1
      else b=m
    }
    return rows[Math.max(0,a-1)]
  }
  return {create,compile,at,safe,extent,signature}
})()
if(typeof module!=='undefined')module.exports=StudyProject

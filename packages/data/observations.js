const BehaviorData=(()=>{
  const us=t=>Math.round(t*1e6)
  const key=(...parts)=>JSON.stringify(parts)
  const unique=values=>Array.from(new Set(values))
  const compare=(a,b)=>a<b?-1:a>b?1:0
  const required=['recording_id','entity_id','layer','start_s','end_s','run_id','state_id']
  const layers=['individual','pair','group']
  const meta=new Set([...required,'condition','group_id','segment_id','observation_id','origin_s','fold','predicted','recording','label','cluster','subject','method','trial','clip_id','video','time','id','source','probability_B'])
  function number(value,label){
    if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(String(value))||!Number.isFinite(+value))throw Error(label+' must be numeric.')
    return +value
  }
  function csv(text){
    const rows=[]
    let field='',row=[],quoted=false,closed=false
    const push=()=>{row.push(field.trim());field='';closed=false}
    const end=()=>{push();if(row.some(Boolean))rows.push(row);row=[]}
    for(let i=text.charCodeAt(0)===65279?1:0;i<text.length;i++){
      const c=text[i]
      if(quoted){
        if(c!=='"')field+=c
        else if(text[i+1]==='"'){field+=c;i++}
        else{quoted=false;closed=true}
      }else if(c===',')push()
      else if(c==='\r'||c==='\n'){end();if(c==='\r'&&text[i+1]==='\n')i++}
      else if(c==='"'&&!field&&!closed)quoted=true
      else if(c==='"'||closed&&!/\s/.test(c))throw Error('Invalid quotes in row '+(rows.length+1)+'.')
      else field+=c
    }
    if(quoted)throw Error('Unclosed quote in CSV.')
    end()
    if(rows.length<2)throw Error('Include column names and at least one row.')
    const header=rows.shift()
    if(header.some(h=>!h||h.length>160)||unique(header).length!==header.length)throw Error('Use unique, non-empty column names.')
    return {header,rows:rows.map((r,i)=>{
      if(r.length!==header.length)throw Error('Row '+(i+2)+' has '+r.length+' fields. Expected '+header.length+'.')
      return Object.fromEntries(header.map((k,j)=>[k,r[j]]))
    })}
  }
  function table(text,columns){
    const {header,rows}=csv(text)
    for(const k of columns)if(!header.includes(k))throw Error('Missing column: '+k)
    return rows
  }
  const time=(rec,a,b)=>key(rec,a,b)
  const observation=(rec,layer,entity,a,b)=>key(rec,layer,entity,a,b)
  function fromTable({header,rows},opt={}){
    const map=opt.map||Object.fromEntries(required.map(k=>[k,header.includes(k)?k:'']))
    const wide=opt.wide||[]
    const roles=Object.values(map).filter(Boolean).concat(wide)
    if(roles.length!==unique(roles).length||roles.some(k=>!header.includes(k)))throw Error('Assign each column to one role.')
    const fields=opt.fields??header.filter(h=>!roles.includes(h)&&!meta.has(h)&&rows.some(r=>r[h])&&rows.every(r=>!r[h]||Number.isFinite(+r[h])))
    if(fields.some(f=>roles.includes(f)||!header.includes(f)))throw Error('Use separate columns for measurements.')
    const coordinates=new Map()
    const origins=new Map(),records=new Map(),assignments=new Map(),units=new Map(),items=[]
    let skipped=0
    const frame=opt.clock==='frames'
    if(frame&&!(Number.isFinite(+opt.fps)&&+opt.fps>0))throw Error('Set frames per second.')
    for(const [i,row] of rows.entries()){
      const at='Row '+(i+2)+' | '
      const read=(role,fallback)=>{
        const value=map[role]?row[map[role]]:fallback
        if(!value||value.length>200||/[\x00-\x1f]/.test(value))throw Error(at+'Invalid or missing '+role+'.')
        return value
      }
      const rec=read('recording_id'),layer=read('layer',opt.layer||'individual').toLowerCase(),entity=read('entity_id')
      if(!layers.includes(layer))throw Error(at+'Use individual, pair or group.')
      const origin=row.origin_s?us(number(row.origin_s,at+'origin_s')):0
      if(!Number.isSafeInteger(origin)||origin<0||origins.has(rec)&&origins.get(rec)!==origin)throw Error(at+'Invalid or inconsistent origin_s.')
      origins.set(rec,origin)
      const tick=k=>{
        const n=number(read(k),at+k)
        if(frame&&!Number.isInteger(n))throw Error(at+'Expected integer frame numbers.')
        const seconds=frame?(n-(opt.oneBased?1:0)+(k==='end_s'&&opt.inclusive?1:0))/opt.fps:n
        return us(seconds)-(opt.clock==='source'?origin:0)
      }
      const a=tick('start_s'),b=tick('end_s')
      if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b+origin)||a<0||a>=b)throw Error(at+'Start must be non-negative and earlier than end.')
      const id=observation(rec,layer,entity,a,b)
      const values=Object.fromEntries(fields.filter(f=>row[f]!=='').map(f=>[f,number(row[f],at+f)]))
      const {tsne_x:x,tsne_y:y}=values
      delete values.tsne_x
      delete values.tsne_y
      if(x!=null&&y!=null){
        const point=coordinates.get(id)
        if(point&&(point[0]!==x||point[1]!==y))throw Error(at+'Use one shared t-SNE position per observation across runs.')
        coordinates.set(id,[x,y])
      }
      for(const field of ['pos_x','pos_y']){
        if(Object.hasOwn(values,field)&&(values[field]<0||values[field]>1))throw Error(at+field+' must be between 0 and 1.')
      }
      const prev=records.get(id)
      if(prev){
        for(const [k,v] of Object.entries(values)){
          if(k==='embedding_x'||k==='embedding_y')continue
          if(Object.hasOwn(prev,k)&&prev[k]!==v)throw Error(at+'Conflicting '+k+' for the same observation.')
          prev[k]=v
        }
      }else records.set(id,Object.fromEntries(Object.entries(values).filter(([k])=>!['embedding_x','embedding_y'].includes(k))))
      const runs=wide.length?wide.map(h=>[h,row[h]]):[[read('run_id',opt.run||'Model 1'),map.state_id?row[map.state_id]:undefined]]
      for(const [run,state] of runs){
        if(state===undefined)throw Error('Choose a state column.')
        if(!state){skipped++;continue}
        if(state.length>120||/[\x00-\x1f]/.test(state))throw Error(at+'Invalid state ID.')
        const k=key(rec,layer,entity,run)
        if(!assignments.has(k))assignments.set(k,[])
        const item={rec,entity,layer,run,state,a,b,id,time:time(rec,a,b),v:records.get(id),projection:values,line:i+2}
        assignments.get(k).push(item)
        items.push(item)
      }
    }
    if(!items.length)throw Error('No state assignments found.')
    for(const track of assignments.values()){
      track.sort((x,y)=>x.a-y.a||x.b-y.b)
      for(let i=1;i<track.length;i++)if(track[i].a<track[i-1].b)
        throw Error('Rows '+track[i-1].line+' and '+track[i].line+' | Duplicate or overlapping windows in one stream. Use non-overlapping states.')
    }
    for(const f of fields)if(f!=='tsne_x'&&f!=='tsne_y')units.set(f,opt.units?.[f]||'')
    if(coordinates.size)for(const row of items)row.tsne=coordinates.get(row.id)
    if(units.has('embedding_x')||units.has('embedding_y')){
      for(const row of items)row.v={...row.v,embedding_x:row.projection.embedding_x,embedding_y:row.projection.embedding_y}
    }
    for(const row of items)delete row.projection
    return dataset(items,units,origins,skipped)
  }
  function dataset(rows,units,origins=new Map(),skipped=0){
    const lengths=new Map(),names=new Map()
    rows.sort((x,y)=>compare(x.rec,y.rec)||compare(x.entity,y.entity)||x.a-y.a||x.b-y.b)
    for(const r of rows){
      lengths.set(r.rec,Math.max(lengths.get(r.rec)||0,r.b))
      const k=key(r.layer,r.run)
      if(!names.has(k))names.set(k,new Set())
      names.get(k).add(r.state)
    }
    const recordings=Array.from(lengths,([recording_id,duration_us])=>({recording_id,duration_us,origin_us:origins.get(recording_id)||0}))
    const order=new Intl.Collator('en',{numeric:true})
    for(const [k,ids] of names)names.set(k,new Set([...ids].sort(order.compare)))
    return {rows,recordings,units,skipped,lengths,names,origins,observations:new Set(rows.map(r=>r.id)).size}
  }
  function demo(store,layer,index,runs,names,scope){
    const {recordings,features}=store.metadata
    const rows=[]
    const units=new Map(features[layer].map(f=>[f.feature_id,f.unit]))
    for(const x of store.query({layer,index,ids:scope})){
      const rec=x.recording_id,origin=recordings[x.ep].origin_us
      const a=x.start_us-origin,b=x.end_us-origin
      for(const run of runs){
        const state=names[x.states[run]]
        rows.push({rec,layer,entity:x.entity_id,run,state,a,b,id:observation(rec,layer,x.entity_id,a,b),
          win:x.id,time:time(rec,a,b),v:x.features})
      }
    }
    const data=dataset(rows,units,new Map(recordings.map(r=>[r.recording_id,r.origin_us])))
    data.recordings=recordings
    data.lengths=new Map(recordings.map(r=>[r.recording_id,r.duration_us]))
    return data
  }
  function adjacent(rows){
    const pairs=[],last=new Map()
    for(const r of rows){
      const k=key(r.rec,r.layer,r.entity,r.run),p=last.get(k)
      if(p&&r.a===p.b)pairs.push([p,r])
      last.set(k,r)
    }
    return pairs
  }
  function intervals(rows){
    const result=[]
    for(const r of [...rows].sort((x,y)=>compare(x.rec,y.rec)||x.a-y.a)){
      const p=result.at(-1)
      if(p&&p.rec===r.rec&&r.a<=p.b)p.b=Math.max(p.b,r.b)
      else result.push({rec:r.rec,a:r.a,b:r.b})
    }
    return result
  }
  return {csv,table,key,unique,required,meta,layers,number,fromTable,us,time,observation,dataset,demo,adjacent,intervals}
})()
if(typeof module!=='undefined')module.exports=BehaviorData

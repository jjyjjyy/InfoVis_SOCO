const DataFiles=(()=>{
  const D=typeof module==='undefined'?BehaviorData:require('./observations')
  const results=typeof module==='undefined'?AnalysisFiles:require('./analyses')
  const shapes={
    behavior:D.required,
    pose:['recording_id','clip_s','member_id','keypoint','x','y'],
    labels:['segment_id','recording_id','start_s','end_s','condition']
  }
  const video=/\.(?:webm|mp4|m4v|mov|ogv)$/i
  const max=64*1024*1024
  async function read(file){
    if(file.size>max)throw Error(file.name+' exceeds 64 MiB. Split the table into smaller files.')
    return file.text()
  }
  const leaf=s=>s.split('/').at(-1)
  const cell=s=>'"'+String(s??'').replaceAll('"','""')+'"'
  function csv(name,header,rows){
    const line=row=>row.map(cell).join(',')
    return new File([[header,...rows].map(line).join('\n')+'\n'],name,{type:'text/csv'})
  }
  class UnknownTable extends Error{}
  function identify(header,declared){
    const found=Object.keys(shapes).filter(type=>shapes[type].every(k=>header.includes(k)))
    if(declared==='signal'||!found.length&&header.includes('rate_hz')&&header.includes('unit')&&header.includes('recording_id'))throw Error('Signal import is not available.')
    if(declared){
      if(!found.includes(declared))throw Error('Columns do not match type "'+declared+'".')
      return declared
    }
    if(found.length!==1)throw new UnknownTable('Could not identify this table. Check the columns or add a JSON descriptor.')
    return found[0]
  }
  async function preview(file){
    const text=await file.slice(0,65536).text()
    const lines=text.split(/\r\n|\r|\n/).filter(l=>l.trim()).slice(0,2)
    return D.csv(lines.join('\n'))
  }
  function tagged(rows,info,name){
    if(!Array.isArray(rows)||!rows.length||rows.some(r=>!r||Array.isArray(r)||typeof r!=='object'))
      throw Error('Expected a non-empty rows array.')
    const map=info.columns||{}
    if(typeof map!=='object'||Array.isArray(map))throw Error('columns must map required names to input names.')
    const columns=new Map()
    for(const [dest,src] of Object.entries(map)){
      if(typeof src!=='string'||!src||columns.has(src))throw Error('Check column mapping for '+dest+'.')
      columns.set(src,dest)
    }
    const fields=D.unique(rows.flatMap(r=>Object.keys(r)))
    if([...columns.keys()].some(k=>!fields.includes(k)))throw Error('A mapped column is missing.')
    const header=fields.map(k=>columns.get(k)||k)
    if(new Set(header).size!==header.length)throw Error('Two columns have the same name.')
    const rec=info.recording_id
    const mapped=rows.map(r=>{
      const record=Object.fromEntries(Object.entries(r).map(([k,v])=>[columns.get(k)||k,v]))
      if(rec!==undefined&&record.recording_id!=null&&String(record.recording_id)!==String(rec))
        throw Error('recording_id does not match the descriptor.')
      if(rec!==undefined)record.recording_id=String(rec)
      if(Object.values(record).some(v=>v!==null&&typeof v==='object'))throw Error('Use scalar values in each row.')
      return record
    })
    if(rec!==undefined&&!header.includes('recording_id'))header.unshift('recording_id')
    const type=identify(header,info.type)
    const first=shapes[type]
    const ordered=[...first,...header.filter(k=>!first.includes(k))]
    return csv(name.replace(/\.json$/i,'.csv'),ordered,mapped.map(r=>ordered.map(k=>Object.hasOwn(r,k)?r[k]:'')))
  }
  async function inspect(file,info={}){
    const {header,rows}=await preview(file)
    const type=identify(header,info.type)
    if(type!=='pose'&&file.size>max)throw Error('Table exceeds 64 MiB.')
    const rec=type==='pose'?rows[0].recording_id:''
    if(rec&&info.recording_id!=null&&rec!==String(info.recording_id))throw Error('Recording ID does not match the data.')
    return {type,file,rec,...(type==='behavior'&&info.recording_id!=null?{expected:String(info.recording_id)}:{})}
  }
  async function entries(files){
    const list=[],used=new Set()
    for(const file of files){
      if(!/\.json$/i.test(file.name))continue
      try{
        const info=JSON.parse((await read(file)).replace(/^\uFEFF/,''))
        if(!info||typeof info!=='object'||info.format==='behaviall')throw Error('Use Open project to load a project folder.')
        if(results.isResult(info)){
          const data=await results.expand(info,async path=>{
            const matches=files.filter(f=>f.name===path)
            if(matches.length!==1)throw Error('Select the result JSON together with '+path+'.')
            used.add(matches[0])
            return read(matches[0])
          })
          list.push(results.asset(data,info.files?null:file))
          continue
        }
        if(info.type==='signal')throw Error('Signal import is not available.')
        if(info.analysis_id)throw Error('No dashboard registered for result type '+info.type+'.')
        if(info.rows&&info.file)throw Error('Use either rows or file.')
        if(info.file){
          const matches=files.filter(f=>f.name===info.file&&/\.csv$/i.test(f.name))
          if(matches.length!==1||used.has(matches[0]))throw Error('Select this JSON and its CSV together: '+info.file)
          const input=matches[0]
          used.add(input)
          const convert=info.columns||info.recording_id!=null&&!(await preview(input)).header.includes('recording_id')
          const output=convert?tagged(D.csv(await read(input)).rows,info,input.name):input
          list.push(await inspect(output,info))
        }else list.push({...await inspect(tagged(info.rows,info,file.name),info),sourceName:file.name})
      }catch(e){throw Error(file.name+' | '+e.message)}
    }
    for(const file of files){
      if(used.has(file)||/\.json$/i.test(file.name))continue
      if(!/\.csv$/i.test(file.name))throw Error('Select CSV or JSON data files.')
      try{list.push(await inspect(file))}catch(e){
        if(files.length===1&&e instanceof UnknownTable)throw e
        throw Error(file.name+' | '+e.message)
      }
    }
    return list
  }
  function movies(files){
    return files.map(file=>{
      if(!video.test(file.name))throw Error('Unsupported video: '+file.name)
      return {type:'video',file,rec:''}
    })
  }
  async function combine(files,units){
    const tables=[]
    for(const item of files){
      const t=D.csv(await read(item.file))
      item.recordings=D.unique(t.rows.map(r=>r.recording_id))
      if(item.expected&&item.recordings.some(k=>k!==item.expected))throw Error(item.file.name+' | Recording ID does not match the descriptor.')
      identify(t.header,'behavior')
      tables.push(t)
    }
    if(!tables.length)return null
    if(tables.length===1)return D.fromTable(tables[0],{units})
    const header=D.unique(tables.flatMap(t=>t.header))
    const rows=tables.flatMap(t=>{
      const absent=header.filter(k=>!t.header.includes(k))
      for(const row of t.rows)for(const k of absent)Object.defineProperty(row,k,{value:'',enumerable:true})
      return t.rows
    })
    return D.fromTable({header,rows},{units})
  }
  function observations(data,name='observations.csv'){
    const measures=[...data.units.keys()]
    const coords=data.rows.some(r=>r.tsne)
    const header=[...D.required,'origin_s',...measures]
    if(coords)header.push('tsne_x','tsne_y')
    const rows=data.rows.slice().sort((a,b)=>a.line-b.line).map(r=>[
      r.rec,r.entity,r.layer,r.a/1e6,r.b/1e6,r.run,r.state,(data.origins.get(r.rec)||0)/1e6,...measures.map(k=>r.v[k]),...(coords?r.tsne||['','']:[])])
    return {type:'behavior',file:csv(name,header,rows),recordings:data.recordings.map(r=>r.recording_id)}
  }
  return {read,leaf,video,csv,entries,movies,combine,inspect,observations,UnknownTable}
})()
if(typeof module!=='undefined')module.exports=DataFiles

const ResultDetails=(()=>{
  const {h}=StudyUI
  const list=values=>'['+values.map(v=>typeof v==='string'?v:JSON.stringify(v)).join(', ')+']'
  const label=key=>key.replaceAll('_',' ').replace(/\bid\b/g,'ID').replace(/^./,x=>x.toUpperCase())
  const tables=new Set(['cases','clips','effects','rows','metrics','predictions'])
  function duration(r){
    const declared=r.parameters?.clip_s??r.clip_s??(r.type==='prediction'?r.parameters?.input_duration_s:null)
    if(declared!=null)return declared
    let seconds
    for(const row of r.type==='prediction'?r.cases||[]:r.clips||[]){
      const span=r.type==='prediction'?row.input_range_s:[row.start_s,row.end_s]
      if(!span)continue
      const value=Math.round((span[1]-span[0])*1e6)/1e6
      if(seconds!=null&&seconds!==value)return 'Variable'
      seconds=value
    }
    return seconds??'Not provided'
  }
  function render(r,conditions=r.conditions){
    const names=Array.isArray(conditions)?conditions.map(c=>c?.name??c):r.condition_names??r.parameters?.condition_names
    const rows=[]
    function row(title,value,path){
      const key=path?' title="'+h(path)+'"':''
      rows.push('<dt'+key+'>'+h(title)+'</dt><dd>'+h(value)+'</dd>')
    }
    row('ID',r.analysis_id,'analysis_id')
    row('Layer',r.layer??'Not provided','layer')
    row('Clip s',duration(r))
    row('Condition names',Array.isArray(names)?list(names):'[]')
    const info=new Map((r.type==='prediction'?r.parameter_info||[]:[]).map(p=>[JSON.stringify(p.path),p]))
    function field(path,value,argument=false){
      const key=path.at(-1)
      const source=(argument?'parameters.':'')+path.join('.')
      const meta=argument&&info.get(JSON.stringify(path))
      const title=meta?.label||path.map(label).join(' / ')
      if(Array.isArray(value)){
        if(!argument&&path.length===1&&tables.has(key))return row(title,value.length+' rows',source)
        value=value.length>40?value.length+' items':list(value)
      }else if(value&&typeof value==='object'){
        const entries=Object.entries(value)
        if(entries.length&&path.length<6){
          for(const [k,v]of entries)field([...path,k],v,argument)
          return
        }
        value=JSON.stringify(value)
      }
      row(title,(value===''?'""':String(value))+(meta?.unit?' '+meta.unit:''),source)
    }
    for(const [k,v]of Object.entries(r.parameters||{})){
      if(k!=='clip_s'&&k!=='condition_names')field([k],v,true)
    }
    for(const [k,v]of Object.entries(r)){
      if(['analysis_id','layer','clip_s','condition_names','parameters','parameter_info'].includes(k))continue
      if(k==='conditions'&&Array.isArray(v)&&v.every(c=>c?.id&&c?.name&&Object.keys(c).length===2)){
        row('Condition IDs',list(v.map(c=>c.id)),k)
      }else field([k],v)
    }
    return `<details class="result-details"><summary>Analysis details</summary><dl>${rows.join('')}</dl></details>`
  }
  return {render}
})()

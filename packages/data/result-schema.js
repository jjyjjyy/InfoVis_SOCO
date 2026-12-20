const ResultSchemas=(()=>{
  const standard=new Set(['classification','comparison','prediction'])
  const reserved=new Set(['analysis','behavior','pose','signal','labels','video','observations','constructor'])
  const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
  const validName=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{0,62}$/.test(s)&&!['constructor','prototype'].includes(s)
  const requireValue=(ok,message)=>{if(!ok)throw Error(message)}
  function checkDashboard(meta){
    const {result_type:type,result_schema:schema}=meta
    if(!type||standard.has(type)){
      requireValue(schema===undefined,'A custom schema needs a unique result_type.')
      return
    }
    requireValue(validName(type)&&!reserved.has(type),'Invalid result_type for '+meta.id+'.')
    requireValue(meta.type==='dashboard'&&schema?.version===1&&object(schema.fields)&&Object.keys(schema.fields).length,'Declare result_schema version 1 and its fields for '+type+'.')
    for(const [key,f] of Object.entries(schema.fields)){
      const msg='Invalid field '+key+' in '+type+'.'
      requireValue(validName(key)&&!['clip_id','analysis_id','run_id'].includes(key)&&object(f),msg)
      requireValue(['number','string','boolean'].includes(f.type)&&Object.keys(f).every(k=>['type','label','unit','optional','min','max'].includes(k)),msg)
      for(const k of ['min','max'])if(k in f)requireValue(f.type==='number'&&Number.isFinite(f[k]),msg)
      for(const k of ['label','unit'])if(k in f)requireValue(typeof f[k]==='string',msg)
      requireValue(!(f.min>f.max)&&(!('optional' in f)||typeof f.optional==='boolean'),msg)
    }
    return schema
  }
  function registry(manifests=[]){
    const schemas=new Map(),owners=new Set()
    function register(meta){
      const schema=checkDashboard(meta)
      const type=meta.result_type
      if(!type)return
      requireValue(!owners.has(type),'Duplicate dashboard for '+type+'.')
      owners.add(type)
      if(schema)schemas.set(type,schema)
    }
    manifests.forEach(register)
    return {register,get:type=>schemas.get(type),has:type=>standard.has(type)||schemas.has(type)}
  }
  function validateRows(schema,rows,clips){
    requireValue(Array.isArray(rows)&&rows.length,'Include a non-empty rows array.')
    for(const [i,r] of rows.entries()){
      const label='Row '+(i+1)+' | '
      requireValue(object(r),label+'Expected an object.')
      if('clip_id' in r)requireValue(clips.has(r.clip_id),label+'Unknown clip_id.')
      for(const k of Object.keys(r))requireValue(k==='clip_id'||Object.hasOwn(schema.fields,k),label+'Unexpected field '+k+'.')
      for(const [k,f] of Object.entries(schema.fields)){
        if(!Object.hasOwn(r,k)&&f.optional)continue
        const v=r[k]
        const present=Object.hasOwn(r,k)&&typeof v===f.type
        const ok=f.type==='number'?Number.isFinite(v)&&!(v<f.min||v>f.max):f.type!=='string'||typeof v==='string'&&v.trim().length>0
        requireValue(present&&ok,label+'Invalid '+k+'.')
      }
    }
  }
  function decode(row,schema){
    for(const [k,v] of Object.entries(row)){
      if(!v.trim()){delete row[k];continue}
      const field=schema.fields[k]
      if(field?.type==='number')row[k]=Number(v)
      if(field?.type==='boolean'&&['true','false'].includes(v))row[k]=v==='true'
    }
    return row
  }
  return {registry,validateRows,decode}
})()
if(typeof module!=='undefined')module.exports=ResultSchemas

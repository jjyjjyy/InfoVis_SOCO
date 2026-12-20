const AnalysisFiles=(()=>{
  const csv=text=>(typeof module==='undefined'?BehaviorData:require('./observations')).csv(text)
  const schemas=typeof module==='undefined'?ResultSchemas:require('./result-schema')
  const prediction=typeof module==='undefined'?PredictionData:require('./prediction')
  const types=schemas.registry(typeof SocoCatalog==='undefined'?[]:SocoCatalog)
  const isResult=obj=>types.has(obj?.type)
  const label=v=>typeof v==='string'&&v.trim().length>0
  const number=v=>typeof v==='number'&&Number.isFinite(v)
  const check=(test,msg)=>{if(!test)throw Error(msg)}
  function unique(list,name){
    check(Array.isArray(list)&&list.length&&list.every(label),name+' must be non-empty strings.')
    const ids=new Set(list)
    check(ids.size===list.length,'Duplicate '+name+'.')
    return ids
  }
  function validate(a){
    if(a?.type==='prediction')return prediction.validate(a)
    check(isResult(a)&&a.schema===1,'Expected a registered analysis result, schema 1.')
    check(['analysis_id','title','run_id'].every(k=>label(a[k])),'Include analysis_id, title and run_id.')
    check(['individual','pair','group'].includes(a.layer),'Invalid analysis layer.')
    if(a.question_id!=null)check(label(a.question_id),'Invalid question_id.')
    if(a.question_title!=null)check(label(a.question_title),'Invalid question_title.')
    if(a.model!=null)check(label(a.model),'Invalid model.')
    const schema=types.get(a.type)
    const names=a.conditions??[]
    check(Array.isArray(names)&&(schema||names.length>=2)&&names.every(c=>label(c?.name)),'Check condition names and IDs.')
    const conditions=names.length?unique(names.map(c=>c.id),'condition IDs'):new Set()
    check(!a.parameters||typeof a.parameters==='object'&&!Array.isArray(a.parameters),'Expected an object for parameters.')
    if(a.states)unique(a.states,'state names')
    const forecast=a.type==='classification'
    check(Array.isArray(a.clips||[]),'Expected clips.')
    const clips=new Set()
    for(const c of a.clips||[]){
      check(label(c?.clip_id)&&!clips.has(c.clip_id),'Missing or duplicate clip_id.')
      clips.add(c.clip_id)
      check((schema&&!conditions.size&&c.condition==null||conditions.has(c.condition))&&label(c.recording_id)&&number(c.start_s)&&c.start_s>=0&&number(c.end_s)&&c.end_s>c.start_s,'Check condition, recording and time for '+c.clip_id+'.')
      if(c.group_id!=null&&a.type==='comparison')check(label(c.group_id),'Invalid group_id for '+c.clip_id+'.')
      if(c.entity_id!=null)check(label(c.entity_id),'Invalid entity_id.')
      if(c.shares!=null)check(Array.isArray(c.shares)&&c.shares.length===a.states?.length&&c.shares.every(v=>number(v)&&v>=0&&v<=1)&&Math.abs(c.shares.reduce((x,y)=>x+y,0)-1)<.001,'Expected state shares summing to 1 for '+c.clip_id+'.')
      if(forecast){
        check(conditions.has(c.predicted)&&['train','validation','test'].includes(c.split),'Check predicted and split for '+c.clip_id+'.')
        if(c.probabilities!=null)check(c.probability_B==null&&prediction.probabilities(c.probabilities,conditions),'Invalid probabilities for '+c.clip_id+'.')
        if(c.probability_B!=null)check(conditions.size===2&&number(c.probability_B)&&c.probability_B>=0&&c.probability_B<=1,'Invalid probability_B.')
      }
      if(c.values!=null)check(typeof c.values==='object'&&!Array.isArray(c.values)&&Object.values(c.values).every(number),'Expected numeric values.')
    }
    if(schema){
      schemas.validateRows(schema,a.rows,clips)
    }else if(forecast){
      check(clips.size>0,'Include predictions with clip times.')
      if(a.metrics?.balanced_accuracy!=null){
        const v=a.metrics.balanced_accuracy
        check(number(v)&&v>=0&&v<=1,'Expected balanced_accuracy between 0 and 1.')
        const test=a.clips.filter(c=>c.split==='test')
        const recalls=a.conditions.map(({id})=>{
          const rows=test.filter(c=>c.condition===id)
          return rows.filter(c=>c.predicted===id).length/rows.length
        })
        check(Math.abs(v-recalls.reduce((x,y)=>x+y,0)/recalls.length)<.001,'balanced_accuracy does not match held-out clips.')
      }
    }else{
      check(Array.isArray(a.effects)&&a.effects.length,'Include at least one effect.')
      unique(a.effects.map(e=>e?.effect_id),'effect IDs')
      for(const e of a.effects){
        const pair=e.contrast??a.conditions.map(c=>c.id)
        check(Array.isArray(pair)&&pair.length===2&&pair.every(id=>conditions.has(id))&&pair[0]!==pair[1],'Specify the two condition IDs for each contrast.')
        check(label(e.metric)&&number(e.estimate)&&typeof e.unit==='string','Check metric, estimate and unit.')
        for(const k of ['a','b','n_A','n_B','ci_low','ci_high','p_adj'])if(e[k]!=null)check(number(e[k]),'Expected numeric '+k+'.')
        for(const k of ['n_A','n_B'])if(e[k]!=null)check(Number.isInteger(e[k])&&e[k]>=0,'Invalid sample size.')
        if(e.ci_low!=null||e.ci_high!=null)check(number(e.ci_low)&&number(e.ci_high)&&e.ci_low<=e.ci_high,'Invalid interval.')
        if(e.p_adj!=null)check(e.p_adj>=0&&e.p_adj<=1,'Invalid adjusted p-value.')
        if(e.interpretation!=null)check(typeof e.interpretation==='string','Invalid interpretation for '+e.effect_id+'.')
        if(e.members!=null)check(Array.isArray(e.members)&&e.members.every(id=>clips.has(id)),'Unknown clip in effect '+e.effect_id+'.')
      }
    }
    return a
  }
  async function expand(meta,read){
    if(!meta.files)return validate(meta)
    const a={...meta}
    delete a.files
    if(a.type==='prediction'){
      const path=meta.files?.cases
      check(Object.keys(meta.files).length===1&&!('cases' in a)&&typeof path==='string'&&/^[^\\/:]+\.csv$/i.test(path),'Specify either cases or a sibling files.cases CSV.')
      return validate({...a,cases:prediction.decode(a,csv(await read(path)).rows)})
    }
    const tables={}
    const schema=types.get(a.type)
    const keys=schema?['clips','rows']:['clips','effects','members','predictions','metrics']
    for(const [key,path] of Object.entries(meta.files)){
      check(keys.includes(key)&&typeof path==='string'&&/^[^\\/:]+\.csv$/i.test(path),'Expected a local CSV file for '+key+'.')
      const rows=csv(await read(path)).rows
      for(const r of rows){
        if(r.run_id)check(r.run_id===a.run_id,'Wrong run_id in '+path)
        if(r.analysis_id)check(r.analysis_id===a.analysis_id,'Wrong analysis_id in '+path)
        if(key==='rows'){
          delete r.run_id
          delete r.analysis_id
          schemas.decode(r,schema)
          continue
        }
        for(const k of Object.keys(r)){
          if(!r[k])delete r[k]
          else if(['start_s','end_s','probability_B','estimate','a','b','n_A','n_B','ci_low','ci_high','p_adj'].includes(k))r[k]=Number(r[k])
          else if(['shares','values','contrast','probabilities'].includes(k))r[k]=JSON.parse(r[k])
        }
      }
      tables[key]=rows
    }
    if(tables.rows)a.rows=tables.rows
    if(tables.clips)a.clips=tables.clips
    if(tables.predictions){
      const clips=new Map((a.clips||[]).map(c=>[c.clip_id,c]))
      a.clips=tables.predictions.map(r=>{
        check(!clips.size||clips.has(r.clip_id),'Prediction for unknown clip.')
        return {...clips.get(r.clip_id),...r}
      })
    }
    if(tables.effects)a.effects=tables.effects
    if(tables.members){
      const effects=new Map((a.effects||[]).map(e=>[e.effect_id,e]))
      for(const row of tables.members){
        const e=effects.get(row.effect_id)
        check(e,'Unknown effect_id in members.')
        ;(e.members??=[]).push(row.clip_id)
      }
    }
    if(tables.metrics)a.metrics=Object.fromEntries(tables.metrics.map(r=>[r.metric,Number(r.value)]))
    return validate(a)
  }
  function asset(result,file){
    const data=validate(result)
    const name=data.analysis_id.replace(/[^a-zA-Z0-9._-]/g,'-')+'.json'
    return {type:'analysis',result:data,file:file||new File([JSON.stringify(data)],name,{type:'application/json'})}
  }
  function catalog(files,data){
    const results=files.filter(f=>f.type==='analysis').map(f=>f.result)
    if(!results.length)return []
    unique(results.map(a=>a.analysis_id),'analysis IDs')
    if(!data)return results
    const durations=new Map(data.recordings.map(r=>[r.recording_id,r.duration_us]))
    const tracks=new Map()
    for(const r of data.rows){
      const k=JSON.stringify([r.rec,r.run,r.layer])
      if(!tracks.has(k))tracks.set(k,new Set())
      tracks.get(k).add(r.entity)
    }
    for(const a of results){
      if(a.type==='prediction')continue
      check(data.rows.some(r=>r.layer===a.layer&&r.run===a.run_id),a.title+' | No matching run and layer.')
      for(const c of a.clips||[]){
        const track=tracks.get(JSON.stringify([c.recording_id,a.run_id,a.layer]))
        check(c.entity_id||!(track?.size>1),a.title+' | Specify entity_id for '+c.clip_id+' to identify the subject.')
        check(track&&(!c.entity_id||track.has(c.entity_id))&&Math.round(c.end_s*1e6)<=durations.get(c.recording_id),a.title+' | Check recording, entity and time for '+c.clip_id+'.')
      }
    }
    return results.map(a=>a.type!=='prediction'&&a.clips?{...a,clips:a.clips.map(c=>c.entity_id?c:{
      ...c,entity_id:[...tracks.get(JSON.stringify([c.recording_id,a.run_id,a.layer]))][0]
    })}:a)
  }
  return {isResult,validate,expand,asset,catalog,schema:types.get,register:types.register}
})()
if(typeof module!=='undefined')module.exports=AnalysisFiles

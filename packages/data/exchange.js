function createExchange(D) {
  function tables(result,data,plan,run){
    const clips=[],links=[],features=[],predictions=[],obs=new Map()
    const keys=[...data.units.keys()]
    for(const c of result.clips){
      const {s}=c,origin=data.origins.get(s.rec)||0
      clips.push([c.id,s.id,s.rec,c.layer,c.entity,origin+c.a,origin+c.b,s.side,s.group,c.observed,c.complete])
      for(const r of c.items){
        links.push([c.id,r.id,Math.min(c.b,r.b)-Math.max(c.a,r.a)])
        obs.set(r.id,[r.id,r.rec,r.entity,r.layer,r.a/1e6,r.b/1e6,origin/1e6,run,r.state,...keys.map(k=>r.v[k]??'')])
      }
      if(c.observed)result.states.forEach((name,i)=>features.push([c.id,run,D.key('share',name),c.shares[i],'fraction']))
    }
    return {
      clips:[['clip_id','segment_id','recording_id','layer','entity_id','start_us','end_us','condition','group_id','observed_us','complete'],clips],
      observations:[['observation_id','recording_id','entity_id','layer','start_s','end_s','origin_s','run_id','state_id',...keys],[...obs.values()]],
      clip_features:[['clip_id','run_id','feature_id','value','unit'],features],
      clip_observations:[['clip_id','observation_id','overlap_us'],links],
      predictions:[['result_id','clip_id','run_id','predicted','split','probability_B','fold'],predictions]
    }
  }
  function check(files,result,run,stamp){
    const {result_id:id,run_id,signature,method,split_unit,validation}=files.meta
    if(!id||run_id!==run||signature!==stamp)throw Error('Project, sample, labels or run differ. Export the current result.json first.')
    const clips=new Map(result.clips.map(c=>[c.id,c]))
    const forecasts=new Map(),effects=new Map()
    const each=(body,extra,visit)=>{
      if(!body)return
      for(const r of D.table(body,['result_id',...extra])){
        if(r.result_id!==id||extra.includes('run_id')&&r.run_id!==run)throw Error('Mismatched result or run ID.')
        visit(r)
      }
    }
    each(files.predictions,['run_id','clip_id','split','predicted'],r=>{
      const c=clips.get(r.clip_id)
      if(!c||forecasts.has(r.clip_id))throw Error('Unknown or repeated prediction clip.')
      if(!['A','B'].includes(r.predicted)||!['test','train','validation'].includes(r.split))throw Error('Check predicted label or split.')
      const probability=r.probability_B?D.number(r.probability_B,'probability_B'):null
      if(probability!==null&&(probability<0||probability>1))throw Error('Probability outside [0, 1].')
      forecasts.set(c.id,{id:c.id,guess:Number(r.predicted==='B'),side:Number(c.s.side==='B'),p:probability,fold:r.fold,split:r.split,eligible:r.split==='test'&&c.complete})
    })
    const opts=files.meta
    each(files.effects,['effect_id','run_id','layer','metric','estimate','unit','n_A','n_B'],r=>{
      if(!r.effect_id||effects.has(r.effect_id)||r.layer!==result.rows[0]?.layer||!r.metric||!r.unit)throw Error('Check the effect ID, layer, metric and unit.')
      if(r.state_id&&!result.states.includes(r.state_id))throw Error('Unknown effect state.')
      for(const k of ['estimate','n_A','n_B','ci_low','ci_high','p_adj'])if(r[k]||['estimate','n_A','n_B'].includes(k))r[k]=D.number(r[k],k)
      if(![r.n_A,r.n_B].every(v=>Number.isSafeInteger(v)&&v>=0))throw Error('Counts must be non-negative integers.')
      if(!method||!opts.analysis_unit||!opts.direction)throw Error('Specify method, analysis_unit and direction in result.json.')
      if(Number.isFinite(r.ci_low)!==Number.isFinite(r.ci_high)||Number.isFinite(r.ci_low)&&(!opts.confidence||r.ci_high<r.ci_low))throw Error('Check interval bounds and confidence level.')
      if(Number.isFinite(r.p_adj)&&(!opts.correction||r.p_adj<0||r.p_adj>1))throw Error('Check p_adj and correction.')
      effects.set(r.effect_id,{...r,clips:new Set()})
    })
    each(files.members,['effect_id','clip_id'],r=>{
      const e=effects.get(r.effect_id)
      if(!e||!clips.has(r.clip_id)||e.clips.has(r.clip_id))throw Error('Unknown or repeated effect membership.')
      e.clips.add(r.clip_id)
    })
    if(!forecasts.size&&!effects.size)throw Error('Select predictions.csv or effects.csv together with result.json.')
    const tests=[...forecasts.values()].filter(p=>p.eligible)
    const rates=[0,1].map(s=>{
      const group=tests.filter(p=>p.side===s)
      return group.filter(p=>p.side===p.guess).length/group.length
    })
    const accuracy=method&&split_unit&&validation&&rates.every(Number.isFinite)?(rates[0]+rates[1])/2:null
    return {forecasts,effects,accuracy,meta:files.meta}
  }
  return {check,tables}
}

if (typeof module !== 'undefined') module.exports = createExchange(require('./observations.js'))

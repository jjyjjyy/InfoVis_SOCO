const fs=require('node:fs')
const path=require('node:path')
const readStore=require('./observations.cjs')
const {videoPlan,videoBins,videoResults}=require('./clip-prediction.cjs')
const {validate}=require('../packages/data/analyses.js')

function analyze(store){
  const data={...store.metadata,query:q=>store.query({...q,layer:'group',index:0})}
  const conditions=data.recordings.map((rec,i)=>({id:'AB'[i],name:'Condition '+(i+1)}))
  const results=[]
  const round=x=>Number(x.toFixed(8))
  const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
  for(const method of data.runs){
    const run=method.run_id
    const states=Array.from({length:5},(_,i)=>'G'+String(i+1).padStart(2,'0'))
    const identify=(id,title)=>({schema:1,analysis_id:id+'-'+run.split('/').at(-1),title:title+' | '+method.name,run_id:run,model:method.name,layer:'group',states,conditions})
    function clips(seconds){
      const plan=videoPlan(data,{a:0,b:1,seconds})
      const bins=videoBins({data},plan)
      if(bins.some(c=>!c.complete))throw Error('The example requires complete clips.')
      return videoResults(bins,method,states.length)
    }
    const block=c=>({clip_id:'AB'[c.side]+(c.index+1),condition:'AB'[c.side],recording_id:c.rows[0].recording_id,
      entity_id:c.rows[0].entity_id,start_s:c.start,end_s:c.end,shares:c.shares.map(round)})
    const prediction=clips(30)
    results.push(validate({...identify('source','Recording identity / State shares'),
      type:'classification',parameters:{target:'Recording identity',clip_s:30,features:'State shares',method:'L2 logistic regression',
        validation:'Five chronological folds per recording. One adjacent clip excluded on either side of the test block.'},
      metrics:{balanced_accuracy:round(prediction.accuracy)},clips:prediction.clips.map(c=>({...block(c),split:'test',
        predicted:'AB'[c.prediction],probability_B:round(c.probability),fold:c.fold+1}))}))
    const minutes=clips(60).clips
    for(const phase of [false,true]){
      const bins=minutes.filter(c=>!phase||c.start<120||c.start>=480)
      const measures=data.features.group
      const clips=bins.map(c=>({...block(c),condition:phase?c.start<120?'A':'B':'AB'[c.side],
        values:Object.fromEntries(measures.map(({feature_id:k})=>[k,round(mean(c.rows.map(r=>r.features[k])))]))}))
      function effect(effect_id,metric,unit,value,state_id){
        const groups=['A','B'].map(k=>clips.filter(c=>c.condition===k))
        const [a,b]=groups.map(group=>mean(group.map(value)))
        return {effect_id,metric,unit,state_id,a:round(a),b:round(b),estimate:round(b-a),n_A:groups[0].length,n_B:groups[1].length}
      }
      const effects=states.map((s,i)=>effect('state-'+i,'State share','pp',c=>c.shares[i]*100,s))
      for(const {feature_id:k,unit} of measures)effects.push(effect(k,k.split('.').pop().replaceAll('_',' '),unit,c=>c.values[k]))
      results.push(validate({...identify(phase?'phase':'recordings',phase?'First vs last 2 min':'Condition 1 vs Condition 2'),
        type:'comparison',conditions:phase?[{id:'A',name:'First 2 min'},{id:'B',name:'Last 2 min'}]:conditions,
        parameters:{clip_s:60,method:'Difference in means',analysis_unit:'One-minute intervals',direction:phase?'Last 2 min - First 2 min':'Condition 2 - Condition 1'},
        clips,effects}))
    }
  }
  return results
}

function bundle(results){
  const {validate}=require('../packages/data/questions.js')
  const questions=validate(require('../data/clips/questions.js'))
  return 'window.BehaviallResults='+JSON.stringify(results)+'\nwindow.BehaviallQuestions='+JSON.stringify(questions)+'\n'
}

if(require.main===module){
  const results=analyze(readStore('clips'))
  const root=path.resolve(__dirname,'../data/clips')
  fs.mkdirSync(path.join(root,'analyses'),{recursive:true})
  for(const r of results)fs.writeFileSync(path.join(root,'analyses',r.analysis_id+'.json'),JSON.stringify(r,null,2)+'\n')
  fs.writeFileSync(path.join(root,'analyses.js'),bundle(results))
  console.log(results.length,'saved analyses')
  for(const a of results.filter(r=>r.metrics))console.log(a.analysis_id,a.metrics.balanced_accuracy)
}
module.exports=Object.assign(analyze,{bundle})

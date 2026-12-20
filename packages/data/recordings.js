const RecordingTable=(()=>{
  const D=typeof module==='undefined'?BehaviorData:require('./observations.js')
  function schema(store){
    const {runs,sets,features}=store.metadata
    const measures=Object.values(features).flat().map(f=>f.feature_id)
    const size=Object.values(sets).reduce((s,t)=>s+t.length,0)*store.windows.length
    return {runs,sets,features,measures,size}
  }
  function *samples(store){
    const {sets,recordings}=store.metadata
    for(const w of store.windows){
      for(const [layer,entities] of Object.entries(sets)){
        for(const index of entities.keys()){
          const row=store.observation(w.id,layer,index)
          const origin=recordings[w.ep].origin_us
          yield {layer,index,w,row,origin,a:w.start_us-origin,b:w.end_us-origin}
        }
      }
    }
  }
  function exportTable(store,layers){
    const {runs,measures}=schema(store)
    const header=[...D.required,'origin_s',...measures]
    const coordinates=Object.values(layers).some(layer=>layer.tsne)
    if(coordinates)header.push('tsne_x','tsne_y')
    const rows=[]
    for(const {layer,row,origin,a,b} of samples(store)){
      const features=measures.map(k=>row.features[k]??'')
      if(coordinates)features.push(...(row.tsne||['','']))
      for(const {run_id:run} of runs){
        rows.push([row.recording_id,row.entity_id,layer,a/1e6,b/1e6,run,layers[layer].names[row.states[run]],origin/1e6,...features])
      }
    }
    return [header,rows]
  }
  return {exportTable}
})()
if(typeof module!=='undefined')module.exports=RecordingTable

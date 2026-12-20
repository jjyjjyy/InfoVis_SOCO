const ExperimentView=(()=>{
  const X=AnalysisContext,E=ExperimentEditor,A=QuestionAnnotations,Q=BehaviorQuestions
  const fields={time_share:'share',bout_rate:'rate',mean_duration:'average',longest:'longest',median:'median',time:'time'}
  const names={...E.measures,longest:'Longest bout',median:'Median bout length',time:'Total time'}
  const cache=new WeakMap()
  const labels=new WeakMap()
  const id=q=>q.question_id??q.id
  const identity=q=>q.question_id?{experiment:q.question_id}:{study:q.id}
  function entries(){
    const ctx=E.context()
    return [...A.questions(),...ctx.questions.map(q=>{
      const a=X.resolve(ctx.annotations,q.annotation_ref)
      const set=X.resolve(ctx.condition_sets,q.condition_ref)
      return {...q,set,annotation:a,behavior:a.name,layer:a.layer,mappings:a.mappings}
    })]
  }
  function current(items,s){
    return items.find(q=>q.question_id?q.question_id===s.experiment:q.id===s.study)||
      (!s.study&&!s.analysis_id&&items.find(q=>q.question_id))||items[0]
  }
  function plan(q,s={}){
    const custom=!!q.question_id
    const metric=custom?(Object.hasOwn(fields,s.measure)?s.measure:q.measure):
      Object.hasOwn(QuestionCharts.metrics,s.measure)?s.measure:'share'
    const key=custom?fields[metric]:metric
    const aggregation=Object.hasOwn(E.aggregations,s.aggregation)?s.aggregation:q.aggregation||'unit_mean'
    return {metric,key,aggregation}
  }
  function compute(q){
    const source=q.annotation?{...q.annotation,set:q.set}:q
    const previous=cache.get(q.annotation||q)
    if(previous?.store===SocoSDK.store&&previous.set===q.set)return previous.data
    const prepared=A.data(source)
    const global=states(source.layer)
    for(const m of prepared.methods)m.states=global.get(m.id)||m.states
    const data=Q.compare(source,prepared)
    cache.set(q.annotation||q,{store:SocoSDK.store,set:q.set,data})
    return data
  }
  function contrast(q,s,conditions){
    const ids=s.contrast??q.contrast??(conditions.length===2?conditions.map(c=>c.id):[])
    const sides=Array.isArray(ids)?ids.map(id=>conditions.findIndex(c=>c.id===id)):[]
    return sides.length===2&&sides[0]!==sides[1]&&!sides.includes(-1)?sides:[]
  }
  function outcome(q,s,d){
    const {key,aggregation}=plan(q,s)
    return ConditionTests.view(d,key,contrast(q,s,d.conditions),aggregation)
  }
  function states(layer){
    const store=SocoSDK.store,names=A.labels(layer)
    if(!labels.has(store))labels.set(store,new Map())
    const layers=labels.get(store)
    if(layers.has(layer))return layers.get(layer)
    const {recordings,runs,sets}=store.metadata
    const ids=new Map(runs.map(r=>[r.run_id,new Set()]))
    for(const [ep] of recordings.entries())for(const index of sets[layer].keys())for(const row of store.query({ep,index,layer})){
      for(const [k,v] of Object.entries(row.states))if(v!=null)ids.get(k)?.add(names[v])
    }
    const table=new Map([...ids].map(([k,v])=>[k,names.filter(x=>v.has(x))]))
    layers.set(layer,table)
    return table
  }
  return {id,identity,entries,current,plan,compute,states,contrast,outcome,names}
})()

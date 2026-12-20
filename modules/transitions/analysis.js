function transitions(rows,keys,allowed){
  const groups=new Map()
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    if(a.ep!==b.ep||a.entity_id!==b.entity_id||a.end_us!==b.start_us||allowed&&!allowed.has(a.id))continue
    const labels=keys.map(key=>[a.states[key],b.states[key]])
    const code=labels[0].join('-')
    if(!groups.has(code))groups.set(code,[])
    groups.get(code).push({a:a.id,b:b.id,labels,name:b.recording_name,ep:b.ep,t:b.start_us})
  }
  return [...groups].sort((a,b)=>b[1].length-a[1].length)
}
function outcomes(events){
  const byCode=new Map()
  for(const e of events){
    const k=e.labels.at(-1).join('-')
    if(!byCode.has(k))byCode.set(k,[])
    byCode.get(k).push(e)
  }
  return [...byCode].sort((a,b)=>b[1].length-a[1].length)
}

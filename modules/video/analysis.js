function testCounts(result){
  const n=result.conditions.length
  const labels=new Map(result.conditions.map((c,i)=>[c.id,i]))
  const matrix=Array.from({length:n},()=>Array.from({length:n},()=>[]))
  const errors=[]
  let total=0
  for(const [index,c] of result.clips.entries()){
    if(c.split!=='test')continue
    const i=labels.get(c.condition),j=labels.get(c.predicted)
    matrix[i][j].push(index)
    if(i!==j)errors.push(index)
    total++
  }
  return {matrix,errors,total}
}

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
  const recalls=matrix.map((row,i)=>row[i].length/row.reduce((s,cell)=>s+cell.length,0))
  const score=recalls.every(Number.isFinite)?recalls.reduce((s,v)=>s+v,0)/n:null
  return {matrix,errors,total,score}
}

function classification(panel,ctx){
  const {result:r,h,pct,highlight}=ctx
  const {matrix,errors,total,score}=testCounts(r)
  const names=r.conditions.map(c=>h(c.name))
  const cells=matrix.map((row,i)=>'<tr><th scope="row">'+names[i]+'</th>'+row.map((items,j)=>
    `<td><button data-cell="${i}-${j}" aria-label="Actual ${names[i]}, predicted ${names[j]}, ${items.length} clips" class="${i===j?'correct':'wrong'}" ${items.length?'':'disabled'}>${items.length}</button></td>`).join('')+'</tr>').join('')
  panel.innerHTML=`<div class="result-stats">
    <div><small>Balanced accuracy</small><strong>${pct(r.metrics?.balanced_accuracy??score)}</strong>
      <span>${total-errors.length} / ${total} test clips correct</span>
      <button type="button" class="light" data-errors ${errors.length?'':'disabled'}>Inspect errors (${errors.length})</button></div>
    <div class="result-scroll"><table aria-label="Confusion matrix, held-out clips"><thead><tr><th>Actual / Predicted</th>
    ${names.map(n=>'<th scope="col">'+n+'</th>').join('')}</tr></thead><tbody>${cells}</tbody></table></div></div>
    <p class="result-note">Rows show actual conditions. Columns show predictions. Select a count to review its test clips. Balanced accuracy averages recall across conditions.</p>`
  panel.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const [i,j]=(b.dataset.cell||'').split('-')
    highlight(b.hasAttribute('data-errors')?errors:matrix[i][j])
  }
}

export default {
  resultType:'classification',
  render(host,ctx){ctx.present({summary:classification})}
}

function classification(panel,ctx){
  const {result:r,h,highlight}=ctx
  const {matrix,errors,total}=testCounts(r)
  const names=r.conditions.map(c=>h(c.name))
  const cells=matrix.map((row,i)=>'<tr><th scope="row">'+names[i]+'</th>'+row.map((items,j)=>
    `<td><button data-cell="${i}-${j}" aria-label="Actual ${names[i]}, predicted ${names[j]}, ${items.length} clips" class="${i===j?'correct':'wrong'}" ${items.length?'':'disabled'}>${items.length}</button></td>`).join('')+'</tr>').join('')
  panel.innerHTML=`<div class="result-stats">
    <div><small>Correct test clips</small><strong>${total-errors.length} / ${total}</strong>
      <button type="button" class="light" data-errors ${errors.length?'':'disabled'}>Inspect errors (${errors.length})</button></div>
    <div class="result-scroll"><table aria-label="Confusion matrix, held-out clips"><thead><tr><th>Actual / Predicted</th>
    ${names.map(n=>'<th scope="col">'+n+'</th>').join('')}</tr></thead><tbody>${cells}</tbody></table></div></div>`
  panel.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const [i,j]=(b.dataset.cell||'').split('-')
    highlight(b.hasAttribute('data-errors')?errors:matrix[i][j])
  }
}

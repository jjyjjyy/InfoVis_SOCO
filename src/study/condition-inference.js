const ConditionInference=(()=>{
  const {h,csv}=StudyUI
  const rendered=new WeakMap()
  const probability=p=>p<.0001?'&lt;0.0001':p.toFixed(4)
  const stars=p=>p<.001?'***':p<.01?'**':p<.05?'*':''
  function adjusted(p){
    if(p==null)return '-'
    const mark=stars(p)
    return mark?'<strong class="q-significant">'+probability(p)+' '+mark+'</strong>':probability(p)
  }
  function render(host,data,out,pairedOnly,question){
    const results=ConditionTests.run(data,out.key,pairedOnly)
    const prior=rendered.get(host)
    const view=out.sides.join('/')+'/'+out.pair
    if(prior?.results===results&&prior.view===view)return
    rendered.set(host,{results,view})
    const {rows,byId}=results
    const [left,right]=out.sides
    const visible=out.pair?rows.filter(r=>r.from===left&&r.to===right||r.to===left&&r.from===right):rows
    const unit=byId?'Unit ID':'Recording'
    const ids=r=>out.pair?[left,right]:[r.from,r.to]
    const title=r=>ids(r).map(i=>data.conditions[i].name).reverse().join(' - ')
    const change=r=>r.delta==null?null:out.pair&&left===r.to?-r.delta:r.delta
    const counts=r=>out.pair&&left===r.to?[r.n2,r.n1]:[r.n1,r.n2]
    const n=r=>r.n1==null?'-':r.paired?r.n1+' paired':counts(r).reverse().join(' / ')+' independent'
    const description=byId?'Each unit ID has equal weight.':'No unit IDs. Recordings are treated as independent units.'
    const note='Two-sided permutation of unit means. Conditions must be exchangeable under the null. '+
      (pairedOnly?'Only complete pairs for each contrast are included.':'Shared IDs are paired. Disjoint IDs use independent samples.')
    const tested=visible.filter(r=>r.p!=null)
    const oneReason=visible.every(r=>r.reason===visible[0].reason&&n(r)===n(visible[0]))
    const significant=tested.filter(r=>r.adjusted<.05)
    const filter=significant.length&&significant.length<visible.length?
      '<label><input type="checkbox" data-significant> Holm p &lt; .05 ('+significant.length+')</label>':''
    const header='<div class="q-bar"><h3>Pairwise tests</h3>'+filter+'<small>'+unit+' / '+h(QuestionCharts.metrics[out.key])+'</small></div>'
    if(!tested.length&&oneReason){
      const r=visible[0]
      const reason=r?.reason||'No mapped states'
      host.innerHTML=header+'<small>No test. '+reason+(r?.n1!=null?' ('+n(r)+').':reason.endsWith('.')?'':'.')+' '+description+'</small>'
      return
    }
    const result=r=>{
      const sample=n(r)+(r.excluded?' ('+r.excluded+' excluded)':'')
      const method=r.p==null?'':(r.exact?'Exact':'Sampled')+' / '+r.total+' permutations'
      return '<tr data-unit-test="'+r.method.index+'">'+(out.pair?'':'<th>'+h(title(r))+'</th>')+
        '<td>'+h(r.method.name)+'</td><td>'+sample+'</td>'+(r.reason?'<td colspan="3">'+r.reason+'</td>':
        '<td>'+QuestionCharts.delta(out.key,0,change(r))+'</td><td title="'+method+'">'+probability(r.p)+'</td><td>'+adjusted(r.adjusted)+'</td>')+'</tr>'
    }
    const narrow=tested.some(r=>r.exact&&r.paired&&r.n1<6)
    const mode=tested.some(r=>!r.exact)?'Exact up to 65,536 assignments. Larger tests use 9,999 random permutations.':'Exact permutations.'
    host.innerHTML=header+'<small>'+h(out.pair?title(visible[0])+' / ':'')+description+'</small>'+
      '<div class="q-test-table"><table><thead><tr>'+(out.pair?'':'<th>Difference</th>')+
      '<th>Method</th><th>Units</th><th>Mean difference</th><th>p</th><th>Holm p</th></tr></thead><tbody>'+
      visible.map(result).join('')+'</tbody></table></div>'+
      '<div class="q-bar"><small>Holm correction / '+rows.length+(rows.length===1?' comparison':' comparisons')+
      ' / * p &lt; .05, ** p &lt; .01, *** p &lt; .001</small><button class="light" data-test-csv>Tests CSV</button></div>'+
      (narrow?'<small>With fewer than 6 pairs, a two-sided exact test cannot reach p &lt; .05.</small>':'')+
      '<details><summary>Test details</summary><p>'+note+' '+mode+' Each difference uses unit means, even when the chart pools time. A unit with no measurable value is omitted. The correction includes all condition pairs for this question and measure, including hidden pairs.</p></details>'
    const checkbox=host.querySelector('[data-significant]')
    const shown=()=>checkbox?.checked?significant:visible
    if(checkbox)checkbox.onchange=()=>{
      host.querySelector('tbody').innerHTML=shown().map(result).join('')
      host.querySelector('.q-test-table').scrollTop=0
    }
    host.querySelector('[data-test-csv]').onclick=()=>csv('condition-tests',
      ['question','measure','run_id','from','to','unit','design','n_from','n_to','excluded','mean_change','unit_of_change','p','p_holm','family_size','exact','permutations','reason'],
      shown().map(r=>[question,out.key,r.method.id,...ids(r).map(i=>data.conditions[i].id),unit,
        r.paired==null?'':r.paired?'paired':'independent',...counts(r),r.excluded,
        r.delta==null?null:change(r)*(out.key==='share'?100:1),out.key==='share'?'pp':out.key==='rate'?'bouts/min':'s',
        r.p,r.adjusted,rows.length,r.exact,r.total,r.reason]))
  }
  return {render,adjusted}
})()

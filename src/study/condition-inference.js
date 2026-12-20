const ConditionInference=(()=>{
  const {h,csv,fmt}=StudyUI
  const C=QuestionCharts
  const probability=p=>p<.0001?'&lt;0.0001':p.toFixed(4)
  function adjusted(p){
    if(p==null)return '-'
    const mark=p<.001?'***':p<.01?'**':p<.05?'*':''
    return mark?'<strong class="q-significant">'+probability(p)+' '+mark+'</strong>':probability(p)
  }
  function matrix(conditions,out,model){
    const rows=out.tests.rows.filter(r=>r.method===model)
    const table=new Map(rows.map(r=>[r.from+'/'+r.to,r]))
    const labels=conditions.map((c,i)=>'<th class="side-'+i+'"><i class="q-dot"></i>'+h(c.name)+'</th>')
    const body=conditions.map((to,i)=>{
      const cells=conditions.map((from,j)=>{
        if(i===j)return '<td class="q-diagonal">-</td>'
        const r=table.get(Math.min(i,j)+'/'+Math.max(i,j))
        const a=out.tests.samples.get(model.id).columns
        const diff=C.delta(out.key,a[j].mean,a[i].mean)
        const pressed=out.pair&&out.sides[0]===j&&out.sides[1]===i
        const title=to.name+' - '+from.name+' / '+(r.reason||'Holm p = '+r.adjusted.toPrecision(4))
        return `<td><button class="light" title="${h(title)}" aria-label="${h(title)}"
          data-matrix-from="${j}" data-matrix-to="${i}" aria-pressed="${pressed}">
          <b>${diff}</b><small>${r.adjusted==null?'No test':adjusted(r.adjusted)}</small></button></td>`
      })
      return '<tr>'+labels[i]+cells.join('')+'</tr>'
    }).join('')
    return `<div class="q-matrix"><table style="min-width:${(conditions.length+1)*87}px" aria-label="Pairwise differences and Holm-adjusted p-values">
      <thead><tr><th>Row - column<br>Holm p</th>${labels.join('')}</tr></thead><tbody>${body}</tbody></table></div>`
  }
  function distribution(out,model){
    const {columns,missing,excluded,paired}=out.tests.samples.get(model.id)
    const unit=out.tests.byId?'unit ID':'recording'
    let dense=false
    const max=out.key==='share'?1:out.sides.reduce((a,i)=>columns[i].values.reduce((n,v)=>Math.max(n,v),a),0)||1
    const lanes=out.sides.map(i=>{
      const {points,mean}=columns[i]
      const stack=new Map()
      const dots=points.map((p,j)=>{
        const x=p.value/max*100
        const bin=Math.round(x/2.5)
        const n=stack.get(bin)||0
        stack.set(bin,n+1)
        if(n>=19)dense=true
        const y=n%19
        const tip=p.id+' / '+C.value(out.key,p.value)+' / '+fmt(p.seconds)+' s observed'
        return `<button data-sample="${j}" data-side="${i}" title="${h(tip)}" aria-label="${h(tip)}"
          style="left:${x}%;margin-top:${(y%2?1:-1)*Math.ceil(y/2)*9}px"></button>`
      })
      const height=28+Math.min(9,Math.ceil((Math.max(1,...stack.values())-1)/2))*18
      const mark=mean==null?'<small>No value</small>':'<i style="left:'+100*mean/max+'%"></i>'
      return `<div class="q-lane side-${i}"><span>${h(out.conditions[out.sides.indexOf(i)].name)}<small>n = ${points.length}</small></span>
        <div class="q-scale" style="height:${height}px">${mark}${dots.join('')}</div><b>${C.value(out.key,mean)}</b></div>`
    })
    const labels=new Set()
    const series=out.sides.map(i=>{
      const values=new Map()
      columns[i].points.forEach((p,j)=>{
        labels.add(p.id)
        values.set(p.id,{value:p.value,j})
      })
      return values
    })
    const table=`<details class="q-unit-list"><summary>Unit values (${labels.size})</summary>
      <div class="q-test-table"><table><thead><tr><th>${out.tests.byId?'Unit ID':'Recording'}</th>
      ${out.conditions.map(c=>'<th>'+h(c.name)+'</th>').join('')}</tr></thead><tbody>${[...labels.keys()].map(id=>
        '<tr><th>'+h(id)+'</th>'+series.map((items,i)=>{
          const p=items.get(id)
          return p?`<td><button class="light" data-point-index="${p.j}" data-side="${out.sides[i]}">${C.value(out.key,p.value)}</button></td>`:'<td>-</td>'
        }).join('')+'</tr>').join('')}</tbody></table></div></details>`
    const notice=[paired?'Complete units across all '+columns.length+' conditions':'',excluded?excluded+' excluded '+(paired?'units':'unit values'):'',
      missing?missing+' rows without an ID':''].filter(Boolean).join(' / ')
    return `<div class="q-distribution">
      <div class="q-bar"><strong>${paired?'Paired units':'Unit distribution'}</strong><small>${dense?'Overlapping points / See unit values':'One point per '+unit} / Vertical line = mean</small></div>
      ${lanes.join('')}<div class="q-lane q-axis"><span></span><div><span>0</span><span>${C.value(out.key,max)}</span></div></div>
      <small data-sample-info aria-live="polite">${h(notice)}</small>${table}</div>`
  }
  function render(host,data,out,model,question,actions){
    host.onclick=host.onfocusin=host.onmouseover=host.onmouseout=null
    if(!out.tests){
      host.innerHTML='<div class="q-bar"><small>Pooled time is descriptive. Tests require one value per unit.</small><button class="light" data-use-units>Compare unit means</button></div>'
      host.querySelector('button').onclick=()=>actions.changeSample('unit_mean')
      return
    }
    const {rows,byId,samples}=out.tests
    const [left,right]=out.sides
    const visible=out.pair?rows.filter(r=>r.from===left&&r.to===right||r.to===left&&r.from===right):rows
    const unit=byId?'Unit ID':'Recording'
    const ids=r=>out.pair?[left,right]:[r.from,r.to]
    const title=r=>ids(r).map(i=>data.conditions[i].name).reverse().join(' - ')
    const change=r=>r.delta==null?null:out.pair&&left===r.to?-r.delta:r.delta
    const counts=r=>out.pair&&left===r.to?[r.n2,r.n1]:[r.n1,r.n2]
    const n=r=>r.paired?r.n1+' paired':counts(r).reverse().join(' / ')+(r.paired===null?'':' independent')
    const tested=visible.filter(r=>r.p!=null)
    const significant=tested.filter(r=>r.adjusted<.05)
    const filter=significant.length&&significant.length<visible.length?
      '<label><input type="checkbox" data-significant> Holm p &lt; .05 ('+significant.length+')</label>':''
    const result=r=>{
      const sample=n(r)+(r.excluded?' ('+r.excluded+' excluded)':'')
      const method=r.p==null?'':(r.exact?'Exact':'Sampled')+' / '+r.total+' permutations'
      return '<tr data-unit-test="'+r.method.index+'">'+(out.pair?'':'<th>'+h(title(r))+'</th>')+
        '<td>'+h(r.method.name)+'</td><td>'+sample+'</td>'+(r.reason?'<td colspan="3">'+h(r.reason)+'</td>':
        '<td>'+C.delta(out.key,0,change(r))+'</td><td title="'+method+'">'+probability(r.p)+'</td><td>'+adjusted(r.adjusted)+'</td>')+'</tr>'
    }
    const single=!tested.length&&visible.every(r=>r.reason===visible[0].reason&&n(r)===n(visible[0]))
    const head=`<div class="q-bar"><h3>${h(model.name)} / ${h(C.metrics[out.key])}</h3>
      ${out.pair&&data.conditions.length>2?'<button class="light" data-all-pairs>All conditions</button>':''}</div>`
    const table=single?'<small>No test. '+h(visible[0].reason)+' ('+n(visible[0])+').</small>':
      '<div class="q-test-table" data-comparisons><table><thead><tr>'+(out.pair?'':'<th>Difference</th>')+
      '<th>Method</th><th>Units</th><th>Mean difference</th><th>p</th><th>Holm p</th></tr></thead><tbody>'+
      visible.map(result).join('')+'</tbody></table></div>'
    const comparison=matrix(data.conditions,out,model)
    host.innerHTML=head+(data.conditions.length===2?'<details><summary>Comparison matrix</summary>'+comparison+'</details>':comparison)+
      distribution(out,model)+
      '<div class="q-bar"><strong>Exploratory tests</strong>'+filter+'<button class="light" data-test-csv>Tests CSV</button></div>'+
      '<small>'+h(out.pair?title(visible[0])+' / ':'')+unit+' / Holm correction across '+rows.length+' planned comparisons</small>'+
      (out.pair||single?table:'<details><summary>All methods and pairs</summary>'+table+'</details>')+
      (tested.some(r=>r.exact&&r.paired&&r.n1<6)?'<small>With fewer than 6 pairs, a two-sided exact test cannot reach p &lt; .05.</small>':'')+
      '<details><summary>Test details</summary><p>Calculated in this browser from the current state assignments. Each unit has equal weight. '+
      (byId?'Unit IDs identify repeated measures.':'Without unit IDs, each recording is one unit.')+
      ' Paired samples use complete observations across all conditions. Independent samples use disjoint IDs. Two-sided permutation tests assume exchangeability. '+
      'Exact up to 65,536 assignments, otherwise 9,999 random permutations. Filtering does not change the Holm correction across methods and pairs. '+
      '* &lt; .05, ** &lt; .01, *** &lt; .001</p></details>'
    const checkbox=host.querySelector('[data-significant]')
    const shown=()=>checkbox?.checked?significant:visible
    if(checkbox)checkbox.onchange=()=>{
      const table=host.querySelector('[data-comparisons]')
      table.querySelector('tbody').innerHTML=shown().map(result).join('')
      if(table.parentElement.tagName==='DETAILS')table.parentElement.open=true
      table.scrollTop=0
    }
    const info=host.querySelector('[data-sample-info]')
    const notice=info.textContent
    const points=[...host.querySelectorAll('[data-sample]')]
    const point=b=>samples.get(model.id).columns[+b.dataset.side].points[+b.dataset.sample]
    host.onmouseover=host.onfocusin=e=>{
      const b=e.target.closest('[data-sample]')
      if(!b)return
      info.textContent=b.title
      for(const p of points)p.classList.toggle('q-match',point(p).id===point(b).id)
    }
    host.onmouseout=e=>{
      if(!e.target.closest('[data-sample]'))return
      info.textContent=notice
      for(const p of points)p.classList.remove('q-match')
    }
    host.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      if('matrixFrom' in b.dataset)actions.contrast(+b.dataset.matrixFrom,+b.dataset.matrixTo)
      if('allPairs' in b.dataset)actions.contrast()
      if('sample' in b.dataset)actions.locate(point(b).row)
      if('pointIndex' in b.dataset)actions.locate(samples.get(model.id).columns[+b.dataset.side].points[+b.dataset.pointIndex].row)
    }
    host.querySelector('[data-test-csv]').onclick=()=>csv('condition-tests',
      ['question','measure','run_id','from','to','unit','design','n_from','n_to','excluded','mean_change','unit_of_change','p','p_holm','family_size','exact','permutations','reason','source','sample'],
      shown().map(r=>[question,out.key,r.method.id,...ids(r).map(i=>data.conditions[i].id),unit,
        r.paired==null?'':r.paired?'paired':'independent',...counts(r),r.excluded,
        r.delta==null?null:change(r)*(out.key==='share'?100:1),out.key==='share'?'pp':out.key==='rate'?'bouts/min':'s',
        r.p,r.adjusted,rows.length,r.exact,r.total,r.reason,'exploratory',out.aggregation]))
  }
  return {render,adjusted}
})()

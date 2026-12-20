function effects(panel,ctx){
  const {result:r,h,fmt,measure,adjusted}=ctx
  const names=new Map(r.conditions.map(c=>[c.id,h(c.name)]))
  const contrasts=r.effects.map(e=>e.contrast||r.conditions.map(c=>c.id))
  const same=contrasts.every(c=>c.every((id,i)=>id===contrasts[0][i]))
  const [first,last]=contrasts[0].map(id=>names.get(id))
  const intervals=r.effects.some(e=>e.ci_low!=null)
  const tests=r.effects.some(e=>e.p_adj!=null)
  const sizes=r.effects.some(e=>e.n_A!=null||e.n_B!=null)
  const values=r.effects.some(e=>e.a!=null||e.b!=null)
  const magnitude=new Map()
  for(const e of r.effects)magnitude.set(e.unit,Math.max(magnitude.get(e.unit)||0,Math.abs(e.estimate)))
  panel.innerHTML=`<div class="result-scroll result-effects"><table><thead><tr><th>Measure</th>${same&&values?'':'<th>Contrast</th>'}
    ${values?'<th>'+(same?first:'First')+'</th><th>'+(same?last:'Second')+'</th>':''}<th>Estimate</th>
    ${sizes?'<th>n</th>':''}${intervals?'<th>Interval</th>':''}${tests?'<th>Adj. p</th>':''}</tr></thead><tbody>${r.effects.map((e,i)=>{
    const bar=49*Math.abs(e.estimate)/(magnitude.get(e.unit)||1)
    const name=[e.state_id,e.metric].filter(Boolean).join(' ')
    return `<tr><td><button data-effect="${i}" aria-pressed="${i===0}">${h(name)}</button></td>
      ${same&&values?'':'<td>'+contrasts[i].map(id=>names.get(id)).join(' / ')+'</td>'}
      ${values?'<td>'+fmt(e.a)+'</td><td>'+fmt(e.b)+'</td>':''}
      <td class="result-change"><i style="left:${e.estimate<0?50-bar:50}%;width:${bar}%"></i>${fmt(e.estimate)} ${h(e.unit)}</td>
      ${sizes?'<td>'+fmt(e.n_A)+' / '+fmt(e.n_B)+'</td>':''}
      ${intervals?'<td>'+(e.ci_low!=null?fmt(e.ci_low)+' to '+fmt(e.ci_high):'-')+'</td>':''}
      ${tests?'<td>'+(adjusted?adjusted(e.p_adj):fmt(e.p_adj))+'</td>':''}</tr>`
    }).join('')}</tbody></table></div>
    ${tests?'<p class="result-note">Reported adjusted p / * &lt; .05, ** &lt; .01, *** &lt; .001</p>':''}
    ${r.parameters?.direction?'<p class="result-note">'+h(r.parameters.direction)+'</p>':''}`
  panel.onclick=e=>{
    const b=e.target.closest('[data-effect]')
    if(!b)return
    for(const node of panel.querySelectorAll('[data-effect]'))node.setAttribute('aria-pressed',String(b===node))
    measure(r.effects[+b.dataset.effect])
  }
}
export default {
  resultType:'comparison',
  render(host,ctx){ctx.present({summary:effects})}
}

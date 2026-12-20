const LayerView=(()=>{
  let columns=[],lastShare=''
  const active=()=>LayerMode.active(state)
  const current=()=>active()?columns:[state]
  const index=()=>active()?columns.indexOf(state):0
  const subjects=key=>Demo.common?Demo.entityNames(key):key==='individual'?Demo.mice.map(subjectName):
    key==='pair'?pairs.map(pair=>pair.map(subjectName).join(' + ')):['All mice']
  const name=ctx=>layers[ctx.layer].title
  const title=ctx=>name(ctx)+' | '+subjects(ctx.layer)[LayerMode.subjects(ctx)[ctx.layer]]
  function header(ctx,i){
    const key=ctx.layer,focus=ctx===state
    const labels=subjects(key)
    const subject=key==='group'&&labels.length===1?'<span class="everyone">'+labels[0]+'</span>':
      `<select data-member="${key}" aria-label="${name(ctx)} subject">${Summary.options(labels,LayerMode.subjects(ctx)[key])}</select>`
    const node=methodsUI[i]
    node.title=''
    node.hidden=charts[i].hidden=false
    node.classList.toggle('layer-focus',focus)
    node.innerHTML=`<button data-focus="${key}" aria-pressed="${focus}" title="Use ${name(ctx)} for settings, measurements and results">${name(ctx)}</button>${subject}<span class="state-tag"></span>`
    charts[i].setAttribute('aria-label',title(ctx))
  }
  function prepare(){
    const enabled=active(),main=document.querySelector('main')
    const keys=enabled?state.layerMode.keys:[]
    main.classList.toggle('layer-mode',enabled)
    main.classList.toggle('comparing',enabled||state.runs.length===2)
    main.style.setProperty('--columns',keys.length||1)
    const picker=el('compare-layers')
    picker.disabled=!Compare.canCross||state.view==='analysis'
    picker.title=!Compare.canCross?'At least two layers are required':state.view==='analysis'?
      'Compare layers in the three cluster tabs':'Compare two or three layers of one model'
    picker.setAttribute('aria-pressed',enabled)
    el('compare').setAttribute('aria-pressed',state.runs.length===2)
    el('mode-single').setAttribute('aria-pressed',!enabled&&state.runs.length===1)
    document.querySelector('.layers').setAttribute('aria-label',enabled?'Visible layers, choose two or three':'Focus layer')
    for(const button of document.querySelectorAll('[data-layer]')){
      if(!enabled||!Compare.hasLayer(button.dataset.layer))continue
      const on=keys.includes(button.dataset.layer)
      button.setAttribute('aria-pressed',on)
      button.disabled=on&&keys.length===2
      button.title=button.disabled?'Keep at least two layers. Enable another layer first.':on?'Hide this layer':'Show this layer'
    }
    for(const [i,chart] of charts.entries()){
      const header=methodsUI[i]
      header.classList.remove('layer-focus')
      chart.removeAttribute('aria-label')
      if(i>=Math.max(keys.length,state.runs.length)){
        header.hidden=chart.hidden=true
        header.replaceChildren()
        chart.replaceChildren()
      }
    }
    el('layer-shares').hidden=!enabled||state.view!=='clusters'
    el('legend').hidden=!el('layer-shares').hidden
    const focused=enabled?name(state):''
    el('report').dataset.layer=focused
    el('query').dataset.layer=focused
    el('measurements').dataset.layer=focused
    el('layer-hint').hidden=!enabled||state.view==='details'
    columns=[]
    lastShare=''
    if(!enabled){
      el('layer-shares').replaceChildren()
      return false
    }
    el('subject').parentElement.hidden=true
    el('swap-methods').hidden=true
    el('save').querySelector('summary').title='Save layer comparison'
    el('save').querySelector('summary').setAttribute('aria-label','Save layer comparison')
    columns=keys.map(key=>{
      if(key===state.layer)return state
      const ctx=LayerMode.peer(state,key)
      ctx.colors=Charts.palette(key+(Demo.real?'-recorded':''))
      return ctx
    })
    columns.forEach(header)
    el('track-names').innerHTML=columns.map(ctx=>`<span class="row-name" title="${title(ctx)}"><span>${name(ctx)}</span><b></b></span>`).join('')
    return true
  }
  function focus(key){
    if(!LayerMode.focus(state,key))return
    update()
  }
  function shareControls(){
    if(state.view!=='clusters')return
    const html=columns.map(ctx=>{
      const stats=LayerMode.shares(ctx)
      const allowed=Demo.common?new Set(StudySource.codes(ctx.layer,ctx.runs[0])):null
      const buttons=stats.filter(c=>!allowed||allowed.has(c.code)).map(({code,count,n,percent})=>{
        const tip=`${title(ctx)} | ${ctx.names[code]} | ${count} / ${n} windows`
        const size=ctx.results[0].groups[code].length
        const pressed=!!ctx.selection&&n===count&&count===size
        return `<button data-code="${code}" title="${tip}" aria-pressed="${pressed}" ${size?'':'disabled'}>${Summary.dot(ctx.colors[code])}${ctx.names[code]} <b>${Charts.percent(percent)}</b></button>`
      })
      return `<div data-shares="${ctx.layer}" aria-label="${name(ctx)} state shares">${buttons.join('')}</div>`
    }).join('')
    if(html!==lastShare)el('layer-shares').innerHTML=lastShare=html
  }
  function live(){
    const tags=el('track-names').querySelectorAll('b')
    columns.forEach((ctx,i)=>{
      if(ctx!==state){
        ctx.active=ctx.all[state.active.id]
        ctx.ep=state.ep
        ctx.time=state.time
        ctx.selection=state.selection
        ctx.selectedEdges=state.selectedEdges
        if(ctx.sourceLink!==state.linked){
          ctx.sourceLink=state.linked
          ctx.layerLink=LayerMode.linkedCells(state,ctx)
        }
      }
      const code=ctx.active.labels[0]
      const tag=methodsUI[i].querySelector('.state-tag')
      tag.innerHTML=code==null?'No observation':Summary.dot(ctx.colors[code])+ctx.names[code]
      tag.title=`${title(ctx)} | ${ctx.names[code]} at ${state.active.i*step} s`
      tags[i].innerHTML=tag.innerHTML
    })
    shareControls()
    const n=state.selection?.size??state.rows.length
    const hint=state.view==='clusters'?`State shares | ${n.toLocaleString('en-US')} ${state.selection?'selected windows':'windows'}`:
      state.linked&&['next','cross'].includes(state.relation)?'Purple = selected windows':'Matched by time'
    el('layer-hint').textContent=`${methods[state.runs[0]][0]} | ${hint}`
  }
  function range(i,value){
    if(!plots[i])return
    const ctx=columns[i]
    Navigation.set(ctx,plots[i],value)
    if(ctx!==state)state.layerMode.settings[ctx.layer]=LayerMode.prefs(ctx)
    if(ctx===state&&el('point-scale'))el('point-scale').value=value?'custom':'all'
    draw()
  }
  function selectChart(i,ids,multiple,key,shift){
    const ctx=columns[i]
    if(!ctx)return
    if(ctx.layerLink&&key?.startsWith('cell-')){
      const cases=ctx.layerLink.lookup.get(key.slice(5))?.items.map(row=>row.id)
      if(!cases?.length)return
      if(state.relation==='next')Review.panelTransitions(cases)
      else select(cases,null,0,title(ctx)+' | Same-time subset')
      return
    }
    focus(ctx.layer)
    if(state.view==='relationships'&&key?.startsWith('cell-'))Review.selectCell(0,key.slice(5),shift)
    else select(ids,key,0,title(state),multiple,shift)
  }
  function bind(){
    el('mode-single').onclick=()=>change('single')
    el('compare').onclick=()=>change(state.runs.length===2?'single':'models')
    el('compare-layers').onclick=()=>change(active()?'single':'layers')
    const headings=document.querySelector('.methods')
    headings.addEventListener('click',e=>{
      if(e.target.dataset.focus)focus(e.target.dataset.focus)
    })
    headings.addEventListener('change',e=>{
      const key=e.target.dataset.member
      if(!key)return
      LayerMode.focus(state,key)
      state[key==='individual'?'mouse':key==='group'?'groupIndex':'pairIndex']=+e.target.value
      update()
    })
    el('layer-shares').onclick=e=>{
      const button=e.target.closest('[data-code]')
      if(!button)return
      const key=button.closest('[data-shares]').dataset.shares
      focus(key)
      const code=+button.dataset.code
      const ids=LayerMode.selectState(state,code,e.shiftKey)
      select(ids,null,0,title(state)+(e.shiftKey?' | Combined states':' | '+state.names[code]),true)
    }
  }
  function change(mode){
    if(mode==='layers')LayerMode.start(state)
    else{
      LayerMode.stop(state)
      Compare.setCompare(state,mode==='models')
    }
    state.differences=false
    state.brushRun=mode==='models'&&state.selection?state.clusterOrigin?.run??null:null
    update()
  }
  return {active,current,index,title,prepare,live,bind,range,selectChart,focus}
})()

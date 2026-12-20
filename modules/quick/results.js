function createResults({ui: StudyUI, table, contrast: Contrast}) {
  const StudyExchange = createExchange(table)
  const {h,pct,button,read,csv,download,actions,dialog,alert}=StudyUI
  async function digest(tables,plan,scope){
    const bytes=new TextEncoder().encode(JSON.stringify([1,tables.clips,tables.observations,plan,scope]))
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
  }
  function open(ctx,result,run,render){
    const tables=StudyExchange.tables(result,ctx.data,ctx.plan,run)
    const node=dialog('External results',`<h3>Export inputs</h3>
      <p>result.json fields: method, validation</p>
      <div class="st-line">${button('meta','result.json') }${Object.keys(tables).filter(k=>k!=='predictions').map(k=>button(k,k+'.csv')).join('')}</div>
      <p>Predictions header</p><code>${tables.predictions[0].join(',')}</code>
      <h3>Load results</h3><p>result.json + predictions.csv or effects.csv | Optional: members.csv</p>
      <div class="st-line"><input type="file" multiple accept=".json,.csv" id="st-return">${button('import','Load results','action')}</div>`)
    const signature=digest(tables,Contrast.exportLabels(ctx.plan),[run,false])
    const save=async()=>{
      const meta={schema:1,dataset:ctx.title,result_id:'result-1',run_id:run,signature:await signature,
        method:'',version:'',split_unit:'',validation:'',direction:ctx.plan.names.B+' - '+ctx.plan.names.A,analysis_unit:'',confidence:'',correction:'',
        seconds:ctx.opts.seconds,fields:Object.fromEntries(ctx.data.units),labels:Contrast.exportLabels(ctx.plan)}
      download('result.json',JSON.stringify(meta,null,2),'application/json')
    }
    const handlers={meta:()=>save().catch(e=>alert(node,e)),async import(){
      try{
        const files={}
        for(const f of node.querySelector('#st-return').files){
          const key=f.name.toLowerCase().replace(/\.csv$/,'')
          if(key==='result.json')files.meta=JSON.parse(await read(f))
          else if(['effects','predictions','members'].includes(key))files[key]=await read(f)
          else throw Error('Unexpected file: '+f.name)
        }
        if(!files.meta)throw Error('Include the matching result.json.')
        const data=StudyExchange.check(files,result,run,await signature)
        if(!node.open)return
        node.close()
        render(data)
      }catch(e){alert(node,e)}
    }}
    for(const [k,t] of Object.entries(tables))handlers[k]=()=>csv(k,...t)
    actions(node,handlers)
  }
  function show(host,data,result,pick,names){
    const m=data.meta
    const tests=[...data.forecasts.values()]
    const rows=Array.from(data.effects.values(),(e,i)=>`<tr><td>${e.clips.size?button('effect',e.metric):h(e.metric)}</td><td>${h(e.state_id)}</td><td>${e.estimate} ${h(e.unit)}</td><td>${Number.isFinite(e.ci_low)?e.ci_low+' to '+e.ci_high:'-'}</td><td>${e.p_adj??'-'}</td><td>${e.n_A} / ${e.n_B}</td></tr>`)
    const lookup=new Map(result.clips.map(c=>[c.id,c]))
    host.innerHTML=`<div class="st-line"><b>External | ${h(m.method||m.result_id)}</b>
      ${data.accuracy===null?'':`<b>Test balanced accuracy ${pct(data.accuracy)}</b>`}</div>
      <p>${[m.split_unit,m.validation,m.direction,m.analysis_unit,m.confidence,m.correction].filter(Boolean).map(h).join(' | ')}</p>
      ${rows.length?`<div class="st-scroll"><table><thead><tr><th>Metric</th><th>State</th><th>Estimate</th><th>Interval</th><th>Adjusted p</th><th>${h(names.A)} / ${h(names.B)}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`:''}
      ${tests.length?`<p>${tests.length} predictions | ${tests.filter(p=>p.eligible).length} scored</p>
      <div class="st-line">${button('errors','Inspect test errors')}<select aria-label="Prediction clip"><option value="">Inspect a prediction</option>
      ${tests.map((p,i)=>{const c=lookup.get(p.id);return `<option value="${i}">${h(c.s.rec)} | ${c.a/1e6} s | ${p.split} ${h(p.fold)} | ${h(names[c.s.side])} predicted ${h(p.guess?names.B:names.A)} | P(${h(names.B)}) ${pct(p.p)}</option>`}).join('')}</select></div>`:''}`
    if(tests.length)host.querySelector('select').onchange=e=>{if(e.target.value)pick(lookup.get(tests[+e.target.value].id).items)}
    actions(host,{errors(){pick(tests.filter(p=>p.eligible&&p.side!==p.guess).flatMap(p=>lookup.get(p.id).items))},
      effect(b){pick([...Array.from(data.effects.values())[b.closest('tr').sectionRowIndex].clips].flatMap(id=>lookup.get(id).items))}})
  }
  return {open,show}
}

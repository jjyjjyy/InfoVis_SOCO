function fitLogistic(train) {
  const counts = [0, 0]
  for (const row of train) counts[row.side]++
  if (Math.min(...counts) < 2) return null

  const weights = new Float64Array(train[0].x.length)
  const gradient = new Float64Array(weights.length)
  let intercept = 0

  function score(x) {
    let z = intercept
    for (let i = 0; i < x.length; i++) z += x[i] * weights[i]
    return 1 / (1 + Math.exp(-z))
  }

  for (let epoch = 0; epoch < 120; epoch++) {
    gradient.fill(0)
    let offset = 0
    for (const { x, side } of train) {
      const residual = (score(x) - side) * 0.5 / counts[side]
      offset += residual
      for (let i = 0; i < x.length; i++) gradient[i] += residual * x[i]
    }
    intercept -= offset
    for (let i = 0; i < weights.length; i++) {
      weights[i] -= gradient[i] + 0.01 * weights[i]
    }
  }
  return score
}

function predictClips(rows,target){
  const valid=rows.filter(r=>r.complete)
  const bySide=(list,side)=>list.filter(r=>r.side===side)
  const covered=list=>list.some(r=>r.side===0)&&list.some(r=>r.side===1)
  const unscored=reason=>({reason,predictions:[],accuracy:null})
  if(!covered(valid))return unscored('Both labels need complete clips. Shorten the clip duration or check the time coverage.')
  const folds=[]
  if(target==='source'){
    const unique=side=>new Set(bySide(rows,side).map(r=>r.rec))
    const a=unique(0),b=unique(1)
    if(a.size!==1||b.size!==1||[...a][0]===[...b][0])
      return unscored('Video source needs two different recordings, one per label.')
    for(let fold=0;fold<5;fold++){
      const test=valid.filter(r=>r.fold===fold)
      const blocked=new Set()
      for(const t of test)for(const j of [-1,0,1])blocked.add(JSON.stringify([t.rec,t.index+j]))
      const train=valid.filter(r=>r.fold!==fold&&!blocked.has(JSON.stringify([r.rec,r.index])))
      folds.push({train,test})
    }
  }else{
    if(valid.some(r=>!r.group))return unscored('Specify independent group IDs in the condition editor for condition prediction.')
    const groups=new Map()
    for(const row of valid){
      if(!groups.has(row.group))groups.set(row.group,new Set())
      groups.get(row.group).add(row.side)
    }
    const ids=[...groups.keys()].sort()
    const groupSets=[0,1].map(s=>ids.filter(g=>groups.get(g).has(s)))
    if(groupSets.some(set=>set.length<2))return unscored('Each label needs at least two independent groups. One video per label supports a source comparison only.')
    const shared=ids.filter(g=>groups.get(g).size===2)
    const singles=groupSets.map(set=>set.filter(g=>!shared.includes(g)))
    const n=Math.min(5,shared.length+Math.min(...singles.map(s=>s.length)))
    const foldOf=new Map()
    shared.forEach((g,i)=>foldOf.set(g,i%n))
    for(const side of singles)side.forEach((g,i)=>foldOf.set(g,(shared.length+i)%n))
    for(let i=0;i<n;i++)folds.push({test:valid.filter(r=>foldOf.get(r.group)===i),train:valid.filter(r=>foldOf.get(r.group)!==i)})
  }
  const predictions=[]
  folds.forEach(({train,test},j)=>{
    if (!covered(test)) return
    const score = fitLogistic(train)
    if (!score) return
    for(const row of test){
      const p=score(row.x)
      predictions.push({id:row.id,side:row.side,p,fold:j+1,guess:Number(p>.5)})
    }
  })
  if(!covered(predictions))return unscored('No valid split. Each training fold needs at least two clips per label and each test fold needs both labels.')
  const rates=[0,1].map(side=>{
    const test=bySide(predictions,side)
    return test.filter(r=>r.guess===side).length/test.length
  })
  return {predictions,rates,accuracy:(rates[0]+rates[1])/2}
}
if (typeof module !== 'undefined') module.exports = Object.assign(predictClips, {fitLogistic})

function createExchange(D) {
  function tables(result,data,plan,run,order){
    const clips=[],links=[],features=[],predictions=[],obs=new Map()
    const keys=[...data.units.keys()]
    for(const c of result.clips){
      const {s}=c,origin=data.origins.get(s.rec)||0
      clips.push([c.id,s.id,s.rec,c.layer,c.entity,origin+c.a,origin+c.b,s.side,s.group,c.observed,c.complete])
      for(const r of c.items){
        links.push([c.id,r.id,Math.min(c.b,r.b)-Math.max(c.a,r.a)])
        obs.set(r.id,[r.id,r.rec,r.entity,r.layer,r.a/1e6,r.b/1e6,origin/1e6,run,r.state,...keys.map(k=>r.v[k]??'')])
      }
      if(c.observed)result.states.forEach((name,i)=>features.push([c.id,run,D.key('share',name),c.shares[i],'fraction']))
      if(order&&c.complete)for(const [k,n] of c.edges){
        const size=result.states.length
        features.push([c.id,run,D.key('transition',result.states[Math.floor(k/size)],result.states[k%size]),n/c.links,'fraction'])
      }
    }
    return {
      clips:[['clip_id','segment_id','recording_id','layer','entity_id','start_us','end_us','condition','group_id','observed_us','complete'],clips],
      observations:[['observation_id','recording_id','entity_id','layer','start_s','end_s','origin_s','run_id','state_id',...keys],[...obs.values()]],
      clip_features:[['clip_id','run_id','feature_id','value','unit'],features],
      clip_observations:[['clip_id','observation_id','overlap_us'],links],
      predictions:[['result_id','clip_id','run_id','predicted','split','probability_B','fold'],predictions]
    }
  }
  function check(files,result,run,stamp){
    const {result_id:id,run_id,signature,method,split_unit,validation}=files.meta
    if(!id||run_id!==run||signature!==stamp)throw Error('Project, sample, labels or run differ. Export the current result.json first.')
    const clips=new Map(result.clips.map(c=>[c.id,c]))
    const forecasts=new Map(),effects=new Map()
    const each=(body,extra,visit)=>{
      if(!body)return
      for(const r of D.table(body,['result_id',...extra])){
        if(r.result_id!==id||extra.includes('run_id')&&r.run_id!==run)throw Error('Mismatched result or run ID.')
        visit(r)
      }
    }
    each(files.predictions,['run_id','clip_id','split','predicted'],r=>{
      const c=clips.get(r.clip_id)
      if(!c||forecasts.has(r.clip_id))throw Error('Unknown or repeated prediction clip.')
      if(!['A','B'].includes(r.predicted)||!['test','train','validation'].includes(r.split))throw Error('Check predicted label or split.')
      const probability=r.probability_B?D.number(r.probability_B,'probability_B'):null
      if(probability!==null&&(probability<0||probability>1))throw Error('Probability outside [0, 1].')
      forecasts.set(c.id,{id:c.id,guess:Number(r.predicted==='B'),side:Number(c.s.side==='B'),p:probability,fold:r.fold,split:r.split,eligible:r.split==='test'&&c.complete})
    })
    const opts=files.meta
    each(files.effects,['effect_id','run_id','layer','metric','estimate','unit','n_A','n_B'],r=>{
      if(!r.effect_id||effects.has(r.effect_id)||r.layer!==result.rows[0]?.layer||!r.metric||!r.unit)throw Error('Check the effect ID, layer, metric and unit.')
      if(r.state_id&&!result.states.includes(r.state_id))throw Error('Unknown effect state.')
      for(const k of ['estimate','n_A','n_B','ci_low','ci_high','p_adj'])if(r[k]||['estimate','n_A','n_B'].includes(k))r[k]=D.number(r[k],k)
      if(![r.n_A,r.n_B].every(v=>Number.isSafeInteger(v)&&v>=0))throw Error('Counts must be non-negative integers.')
      if(!method||!opts.analysis_unit||!opts.direction)throw Error('Specify method, analysis_unit and direction in result.json.')
      if(Number.isFinite(r.ci_low)!==Number.isFinite(r.ci_high)||Number.isFinite(r.ci_low)&&(!opts.confidence||r.ci_high<r.ci_low))throw Error('Check interval bounds and confidence level.')
      if(Number.isFinite(r.p_adj)&&(!opts.correction||r.p_adj<0||r.p_adj>1))throw Error('Check p_adj and correction.')
      effects.set(r.effect_id,{...r,clips:new Set()})
    })
    each(files.members,['effect_id','clip_id'],r=>{
      const e=effects.get(r.effect_id)
      if(!e||!clips.has(r.clip_id)||e.clips.has(r.clip_id))throw Error('Unknown or repeated effect membership.')
      e.clips.add(r.clip_id)
    })
    if(!forecasts.size&&!effects.size)throw Error('Select predictions.csv or effects.csv together with result.json.')
    const tests=[...forecasts.values()].filter(p=>p.eligible)
    const rates=[0,1].map(s=>{
      const group=tests.filter(p=>p.side===s)
      return group.filter(p=>p.side===p.guess).length/group.length
    })
    const accuracy=method&&split_unit&&validation&&rates.every(Number.isFinite)?(rates[0]+rates[1])/2:null
    return {forecasts,effects,accuracy,meta:files.meta}
  }
  return {check,tables}
}

if (typeof module !== 'undefined') module.exports = createExchange(require('./observations.js'))

function createLabelEditor({ui: StudyUI, table: BehaviorData, contrast: Contrast}) {
  const {h,id,dialog,file,button,picker,option,input,alert,read,csv,actions,seconds}=StudyUI
  const exportFile=plan=>csv('labels',Contrast.header,Contrast.exportLabels(plan))
  const fields=Contrast.header.slice(0,8)
  function open(data,current,selection,commit){
    const recs=[...data.lengths.keys()]
    const label=(rec,a,b,side)=>({segment_id:'',recording_id:rec,start_s:seconds(a),end_s:seconds(b),condition:side,group_id:rec,layer:'',entity_id:''})
    const recordings=()=>recs.map((r,i)=>label(r,0,data.lengths.get(r),['A','B'][i]||'Exclude'))
    const phase=t=>recs.flatMap(r=>{
      const b=data.lengths.get(r)
      return [label(r,0,t,'A'),label(r,b-t,b,'B')]
    })
    const from=plan=>Contrast.exportLabels(plan).map(row=>Object.fromEntries(fields.map((f,i)=>[f,row[i]])))
    const shortest=[...data.lengths.values()].reduce((x,y)=>Math.min(x,y))
    let draft=current?from(current):recs.length===1?phase(Math.floor(shortest/2)):recordings()
    const undo=[]
    const node=dialog('Edit A/B conditions',`<div class="st-line">
       <label>A<input id="label-a" maxlength="60" value="${h(current?.names.A||'A')}"></label>
       <label>B<input id="label-b" maxlength="60" value="${h(current?.names.B||'B')}"></label>
       ${file('labels','Import labels') }${button('export','Export labels')}</div>
       <div class="st-line st-preset">${button('byrec','By recording')}<label>Seconds<input type="number" min="0" step="any" id="phase-s" value="${seconds(Math.min(120e6,Math.floor(shortest/2)))}"></label>
       ${button('phase','First / last')}${button('split','Split clips')}${picker('selection-side','Assign to',['A','B','Exclude'],'A')}${button('selected','Use selection ('+selection.length+')')}</div>
       <p>Seconds from the start of each recording. Selected times apply to all entities in a recording. Unlabeled time is excluded. Use the same group ID for repeated recordings of the same experimental unit.</p>
       <div class="st-scroll"><table class="label-plan"><thead><tr><th><input type="checkbox" id="st-check-all" aria-label="All intervals"></th><th>Recording</th><th>Start (s)</th><th>End (s)</th><th>Label</th><th>Group ID</th><th></th></tr></thead><tbody id="label-list"></tbody></table></div>
       <div class="st-line">${button('add','Add interval')}${button('bulk','Label checked')}${button('undo','Undo')}${button('clear','Clear rows')}<span id="label-count"></span></div>
       <div class="st-line st-end">${current?button('reset','Reset conditions'):''}${button('apply','Apply conditions','action')}</div>`)
    const list=id('label-list')
    const errors=e=>alert(node,e)
    const names=()=>({A:id('label-a').value.trim()||'A',B:id('label-b').value.trim()||'B'})
    const rows=()=>draft.map((r,i)=>({...r,condition_name:names()[r.condition]}))
    const validate=()=>Contrast.validate(rows(),data)
    const keep=()=>{
      undo.push({draft:structuredClone(draft),...names()})
      if(undo.length>20)undo.shift()
    }
    function count(){
      try{
        const plan=validate()
        const parts=['A','B'].map(s=>{
          const group=plan.segments.filter(r=>r.side===s)
          return s+' '+seconds(Contrast.sum(group.map(r=>r.b-r.a)))+' s / '+new Set(group.map(r=>r.rec)).size+' recordings'
        })
        id('label-count').textContent=parts.join(' | ')
        errors('')
      }catch(e){id('label-count').textContent='';errors(e)}
    }
    function draw(){
      let n=0
      const ids=new Set(draft.map(r=>r.segment_id))
      for(const r of draft)if(!r.segment_id){
        while(ids.has('s'+(++n))){}
        r.segment_id='s'+n
      }
      list.innerHTML=draft.map((r,i)=>`<tr data-i="${i}"><td><input type="checkbox" aria-label="Interval ${i+1}"></td><td><select data-field="recording_id" aria-label="Recording">${recs.map(rec=>option(rec,rec,r.recording_id)).join('')}</select>${r.entity_id?'<small>'+h(r.layer)+' / '+h(r.entity_id)+'</small>':''}</td>
        <td>${input('start_s',r.start_s,'number')}</td><td>${input('end_s',r.end_s,'number')}</td>
        <td><select data-field="condition" aria-label="Label">${['A','B','Exclude'].map(v=>option(v,v,r.condition)).join('')}</select></td>
        <td>${input('group_id',r.group_id)}</td><td><button type="button" data-do="drop" class="light" aria-label="Remove interval ${i+1}">Remove</button></td></tr>`).join('')
      id('st-check-all').checked=false
      node.querySelector('[data-do=undo]').disabled=!undo.length
      node.querySelector('[data-do=selected]').disabled=!selection.length
      count()
    }
    id('st-check-all').onchange=e=>{for(const b of list.querySelectorAll('[type=checkbox]'))b.checked=e.target.checked}
    list.onchange=e=>{
      const r=draft[+e.target.closest('tr').dataset.i],k=e.target.dataset.field
      if(!k)return
      keep()
      if(k==='recording_id'){
        if(r.group_id===r.recording_id)r.group_id=e.target.value
        r.end_s=String(seconds(data.lengths.get(e.target.value)))
        r.layer=r.entity_id=''
      }
      r[k]=e.target.value.trim()
      if(k==='recording_id')draw()
      else{node.querySelector('[data-do=undo]').disabled=false;count()}
    }
    const replace=rows=>{keep();draft=rows;draw()}
    const rename=(a,b)=>{id('label-a').value=a;id('label-b').value=b}
    actions(node,{
      byrec(){replace(recordings())},
      phase(){
        const t=BehaviorData.us(+id('phase-s').value)
        if(!(t>0&&2*t<=shortest))return errors('Choose a positive duration up to half of the shortest recording.')
        replace(phase(t))
      },
      split(){
        const t=BehaviorData.us(+id('phase-s').value)
        if(!Number.isSafeInteger(t)||t<1)return errors('Choose a positive clip duration.')
        if(recs.reduce((count,r)=>count+Math.ceil(data.lengths.get(r)/t),0)>1000)return errors('Use longer clips or load labels from CSV for more than 1,000 intervals.')
        const next=[]
        for(const rec of recs){
          const end=data.lengths.get(rec)
          for(let a=0;a<end;a+=t)next.push(label(rec,a,Math.min(end,a+t),'Exclude'))
        }
        replace(next)
      },
      bulk(){
        const selected=[...list.querySelectorAll('tr')].filter(r=>r.querySelector('input').checked)
        if(!selected.length)return errors('Check the intervals to label.')
        keep()
        for(const r of selected)draft[+r.dataset.i].condition=id('selection-side').value
        draw()
      },
      selected(){
        const times=BehaviorData.intervals(selection)
        if(draft.some(r=>r.entity_id&&times.some(t=>t.rec===r.recording_id&&+r.start_s<seconds(t.b)&&+r.end_s>seconds(t.a))))
          return errors('Selected times overlap entity-specific labels. Edit those rows separately.')
        let next=draft
        for(const {rec,a,b} of times){
          const group=next.find(r=>r.recording_id===rec)?.group_id??rec
          next=next.flatMap(r=>{
            if(r.recording_id!==rec||+r.start_s>=seconds(b)||+r.end_s<=seconds(a))return [r]
            return [...(+r.start_s<seconds(a)?[{...r,end_s:seconds(a)}]:[]),...(+r.end_s>seconds(b)?[{...r,segment_id:'',start_s:seconds(b)}]:[])]
          })
          next.push({...label(rec,a,b,id('selection-side').value),group_id:group})
        }
        replace(next.sort((a,b)=>a.recording_id.localeCompare(b.recording_id)||a.start_s-b.start_s))
      },
      add(){
        const rec=recs.find(rec=>!draft.some(r=>r.recording_id===rec))||draft.at(-1)?.recording_id||recs[0]
        const end=draft.filter(r=>r.recording_id===rec).reduce((n,r)=>Math.max(n,+r.end_s),0)
        replace([...draft,label(rec,end<seconds(data.lengths.get(rec))?BehaviorData.us(end):0,data.lengths.get(rec),draft.at(-1)?.condition==='A'?'B':'A')])
        list.lastElementChild.scrollIntoView({block:'nearest'})
      },
      clear(){replace([])},
      drop(b){replace(draft.filter((_,i)=>i!==+b.closest('tr').dataset.i))},
      undo(){const prev=undo.pop();draft=prev.draft;rename(prev.A,prev.B);draw()},
      export(){try{exportFile(validate())}catch(e){errors(e)}},
      reset(){commit(null);node.close()},
      async apply(b){
        try{
          const plan=validate()
          for(const s of ['A','B'])if(!plan.segments.some(r=>r.side===s))throw Error('Assign at least one interval to each condition.')
          if(plan.names.A===plan.names.B)throw Error('Choose two different condition names.')
          b.disabled=true
          await commit(plan)
          node.close()
        }catch(e){errors(e)}finally{b.disabled=false}
      }
    })
    node.querySelector('[data-file=labels]').onchange=async e=>{
      try{
        const plan=Contrast.labels(await read(e.target.files[0]),data)
        keep()
        rename(plan.names.A,plan.names.B)
        draft=from(plan)
        draw()
      }catch(err){errors(err)}finally{e.target.value=''}
    }
    draw()
  }
  return {open,exportFile}
}

function createResults({ui: StudyUI, table, contrast: Contrast}) {
  const StudyExchange = createExchange(table)
  const {h,pct,button,read,csv,download,actions,dialog,alert}=StudyUI
  async function digest(tables,plan,scope){
    const bytes=new TextEncoder().encode(JSON.stringify([1,tables.clips,tables.observations,plan,scope]))
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
  }
  function open(ctx,result,run,render){
    const tables=StudyExchange.tables(result,ctx.data,ctx.plan,run,ctx.opts.order)
    const node=dialog('External results',`<h3>Export inputs</h3>
      <p>Use the same run, sample and A/B intervals when returning results. Fill in the method and validation fields in result.json.</p>
      <div class="st-line">${button('meta','result.json') }${Object.keys(tables).filter(k=>k!=='predictions').map(k=>button(k,k+'.csv')).join('')}</div>
      <p>Predictions header</p><code>${tables.predictions[0].join(',')}</code>
      <h3>Load results</h3><p>Select result.json and predictions.csv or effects.csv together. Include members.csv for linked effects.</p>
      <div class="st-line"><input type="file" multiple accept=".json,.csv" id="st-return">${button('import','Load results','action')}</div>`)
    const signature=digest(tables,Contrast.exportLabels(ctx.plan),[run,ctx.opts.order])
    const save=async()=>{
      const meta={schema:1,dataset:ctx.title,result_id:'result-1',run_id:run,signature:await signature,
        method:'',version:'',split_unit:'',validation:'',direction:'B - A',analysis_unit:'',confidence:'',correction:'',
        seconds:ctx.opts.seconds,transitions:ctx.opts.order,fields:Object.fromEntries(ctx.data.units),labels:Contrast.exportLabels(ctx.plan)}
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
  function show(host,data,result,pick){
    const m=data.meta
    const tests=[...data.forecasts.values()]
    const rows=Array.from(data.effects.values(),(e,i)=>`<tr><td>${e.clips.size?button('effect',e.metric):h(e.metric)}</td><td>${h(e.state_id)}</td><td>${e.estimate} ${h(e.unit)}</td><td>${Number.isFinite(e.ci_low)?e.ci_low+' to '+e.ci_high:'-'}</td><td>${e.p_adj??'-'}</td><td>${e.n_A} / ${e.n_B}</td></tr>`)
    const lookup=new Map(result.clips.map(c=>[c.id,c]))
    host.innerHTML=`<div class="st-line"><b>External | ${h(m.method||m.result_id)}</b>
      ${data.accuracy===null?'':`<b>Test balanced accuracy ${pct(data.accuracy)}</b>`}</div>
      <p>${[m.split_unit,m.validation,m.direction,m.analysis_unit,m.confidence,m.correction].filter(Boolean).map(h).join(' | ')}</p>
      ${rows.length?`<div class="st-scroll"><table><thead><tr><th>Metric</th><th>State</th><th>Estimate</th><th>Interval</th><th>Adjusted p</th><th>A / B</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`:''}
      ${tests.length?`<p>${tests.length} predictions | Only complete test clips with documented validation contribute to the score.</p>
      <div class="st-line">${button('errors','Inspect test errors')}<select aria-label="Prediction clip"><option value="">Inspect a prediction</option>
      ${tests.map((p,i)=>{const c=lookup.get(p.id);return `<option value="${i}">${h(c.s.rec)} | ${c.a/1e6} s | ${p.split} ${h(p.fold)} | ${c.s.side} predicted ${p.guess?'B':'A'} | P(B) ${pct(p.p)}</option>`}).join('')}</select></div>`:''}`
    if(tests.length)host.querySelector('select').onchange=e=>{if(e.target.value)pick(lookup.get(tests[+e.target.value].id).items)}
    actions(host,{errors(){pick(tests.filter(p=>p.eligible&&p.side!==p.guess).flatMap(p=>lookup.get(p.id).items))},
      effect(b){pick([...Array.from(data.effects.values())[b.closest('tr').sectionRowIndex].clips].flatMap(id=>lookup.get(id).items))}})
  }
  return {open,show}
}

function createDashboard(services) {
  const {ui: StudyUI, table: BehaviorData, contrast: Contrast} = services
  const StudyResults = createResults(services)
  const {h,fmt,pct,seconds,unit,picker,color,swatch,card,button,actions,csv}=StudyUI
  const {sum,analyze,common,summarize,vectors}=Contrast
  const letters=['A','B']
  function schedule(result,ctx,finish){
    const {order,target}=ctx.opts
    const k=result.states.length,work=result.clips.length*(k+(order?k*k:0))
    if(work>300000)return finish({reason:'Too many inputs for a quick check. Use shares only, longer clips or External results.'})
    if(target==='source'&&result.sections.length!==2)return finish({reason:'Use one continuous interval and one subject per video for a source comparison.'})
    const rows=vectors(result,order)
    const script=fitLogistic.toString()+'\n'+predictClips.toString()+'\nonmessage=e=>postMessage(predictClips(...e.data))'
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
    try{
      const worker=new Worker(url)
      ctx.signal.addEventListener('abort',()=>worker.terminate(),{once:true})
      worker.onmessage=e=>{worker.terminate();if(!ctx.signal.aborted)finish(e.data)}
      worker.onerror=()=>{worker.terminate();finish({reason:'Background calculation failed. Try a smaller sample.'})}
      worker.postMessage([rows,target])
    }catch{
      if(work>20000)finish({reason:'Enable workers or use fewer clips.'})
      else setTimeout(()=>{if(!ctx.signal.aborted)finish(predictClips(rows,target))},0)
    }finally{URL.revokeObjectURL(url)}
  }
  function runPanel(host,ctx,result,run){
    const {opts,plan}=ctx
    const {clips,states,totals,excluded}=result
    const colors=states.map((_,i)=>color(ctx.layer,i))
    const condition=s=>plan.names[s]===s?s:s+' | '+plan.names[s]
    const display=rec=>ctx.data.recordings.find(r=>r.recording_id===rec)?.name||rec
    const who=(rec,entity)=>entity.startsWith(rec+'/')?'':entity+' | '
    const unitName=f=>f?ctx.data.units.get(f)||'units':'pp'
    const label=c=>c.s.rec+' | '+c.entity+' | '+seconds(c.a)+' - '+seconds(c.b)+' s'
    const stats=states.map(state=>summarize(result,{state}))
    const selectable=Array.from(ctx.data.units.keys()).filter(f=>result.rows.some(r=>Number.isFinite(r.v[f])))
    const choices=[...states.map((name,i)=>['s'+i,'Share | '+name]),...selectable.map((f,i)=>['m'+i,unit(ctx.data,f)])]
    if(!opts.measures)opts.measures=new Map()
    let forecasts=new Map(),current=null
    host.innerHTML=`<div class="st-line"><h2>${h(run)}</h2>
      ${button('results','External results') }${button('save','Save CSV')}</div>
      <p>${letters.map(s=>h(condition(s))+' | '+seconds(totals[s])+' s').join(' &nbsp; / &nbsp; ')} &nbsp; | &nbsp; Excluded ${seconds(excluded)} s | ${clips.filter(c=>c.complete).length} / ${clips.length} complete clips</p>
      <section class="st-score" aria-live="polite"></section>
      <h3>State share by clip (%)</h3>
      <div class="st-keys">${states.map((s,i)=>`<span>${swatch(colors[i])}${h(s)}</span>`).join('')}</div>
      <div class="st-bars"></div><div class="st-detail" aria-live="polite">Select a bar to inspect a clip.</div>
      <div class="st-line"><h3>Change by group</h3>${picker('measure-'+ctx.runs.indexOf(run),'Measure',choices,opts.measures.get(run))}</div>
      <div class="st-change"></div>
      <details><summary>All state shares | observed time</summary>
        <div class="st-scroll"><table><thead><tr><th>State</th><th>A (%)</th><th>B (%)</th><th>B - A (pp)</th></tr></thead>
          <tbody>${stats.map(({pool},i)=>`<tr><th>${swatch(colors[i])}${h(states[i])}</th><td>${fmt(pool.a.value)}</td><td>${fmt(pool.b.value)}</td><td>${fmt(pool.delta)}</td></tr>`).join('')}</tbody></table></div></details>
      <section class="st-external"></section>`
    const bars=host.querySelector('.st-bars'),detail=host.querySelector('.st-detail')
    const groups=Contrast.groupBy(clips,c=>BehaviorData.key(c.s.id,c.entity))
    const steps=[...groups.values()].reduce((m,g)=>Math.max(m,g.length),1)
    let offset=0
    bars.innerHTML=[...groups.values()].map(list=>{
      const {s,entity}=list[0]
      return `<div class="st-band"><div><b>${h(condition(s.side))}</b> | ${h(display(s.rec))} | ${h(who(s.rec,entity))}${seconds(s.a)} - ${seconds(s.b)} s</div>
        <div class="st-stacks" style="--steps:${steps}">${list.map(c=>{
          const text=label(c)+' | '+seconds(c.observed)+' s observed'+(c.observed?' | '+c.shares.map((p,i)=>p?states[i]+' '+pct(p):'').filter(Boolean).join(', '):'')
          return `<button data-bin="${offset++}" title="${h(text)}" aria-label="${h(text)}" ${c.observed?'':'disabled'} class="${c.complete?'':'st-partial'}">
            <span>${c.shares.map((p,i)=>p?`<i style="background:${colors[i]};height:${100*p}%"></i>`:'').join('')}</span><small>${seconds(c.a)}</small></button>`
        }).join('')}</div></div>`
    }).join('')+'<p>Clip start (s) | Each stack = 100% of observed time. Dashed = incomplete. Empty = no observation.</p>'
    const bands=[...bars.querySelectorAll('[data-bin]')]
    let last = []
    function highlight() {
      const {recording, time} = ctx.clock()
      const next = clips.flatMap((clip, i) =>
        clip.s.rec === recording && time >= clip.a && time < clip.b && clip.observed ? [i] : []
      )
      if (last.length === next.length && last.every((id, i) => id === next[i])) return
      for (const i of last) bands[i].classList.remove('st-playing')
      for (const i of next) bands[i].classList.add('st-playing')
      last = next
    }
    ctx.events.addEventListener('time', highlight, {signal: ctx.signal})
    highlight()
    const describe=i=>{
      const c=clips[i],p=forecasts.get(c.id)
      detail.textContent=label(c)+' | '+c.shares.map((v,j)=>v?states[j]+' '+pct(v):'').filter(Boolean).join(', ')+(p?' | Predicted '+letters[p.guess]+' | P(B) '+pct(p.p):'')
    }
    bars.onclick=e=>{
      const b=e.target.closest('[data-bin]')
      if(!b)return
      current=+b.dataset.bin
      bars.querySelector('[aria-pressed=true]')?.removeAttribute('aria-pressed')
      b.setAttribute('aria-pressed','true')
      describe(current)
      ctx.pick(clips[current].items)
    }
    const select=host.querySelector('select')
    function differences(){
      opts.measures.set(run,select.value)
      const i=+select.value.slice(1),metric=select.value[0]==='m'?selectable[i]:null
      const summary=metric?summarize(result,{metric}):stats[i]
      const {groups,paired,delta,means,named,pool}=summary
      const scale=groups.reduce((v,g)=>Math.max(v,Math.abs(g.delta||0)),Math.abs(delta||0))||1
      const row=(name,a,b,d,n)=>`<tr><td>${n==null?'<b>'+h(name)+'</b>':`<button data-group="${n}" class="light">${h(name)}</button>`}</td>
        <td>${fmt(a)}</td><td>${fmt(b)}</td><td><div class="st-effect">${d==null?'':`<i style="left:${50+46*d/scale}%"></i>`}</div></td><td>${fmt(d)}</td></tr>`
      const div=host.querySelector('.st-change')
      div.innerHTML=`<div class="st-scroll"><table><thead><tr><th>${named?'Group':'Group / recording'}</th><th>A</th><th>B</th><th>Lower in B &nbsp; | &nbsp; Higher in B</th><th>B - A (${h(unitName(metric))})</th></tr></thead>
        <tbody>${groups.map((g,j)=>row(g.name,g.a.value,g.b.value,g.delta,j)).join('')}
        ${row(paired?'Paired mean':'Group mean',...means,delta)}${row('Pooled',pool.a.value,pool.b.value,pool.delta)}</tbody></table></div>
        <p>${paired?paired+' paired groups. Unpaired groups excluded from the paired mean.':'Each group contributes equally within a condition.'} Pooled by ${metric?'complete observations':'observed time (%)'}. A: ${fmt(pool.a.n)} | B: ${fmt(pool.b.n)} ${metric?'observations':'s'}. Group rows select source intervals.</p>`
      div.onclick=e=>{
        const b=e.target.closest('[data-group]')
        if(b)ctx.pick(groups[+b.dataset.group].sections.flatMap(t=>t.parts.map(p=>p.r)))
      }
    }
    select.onchange=differences
    differences()
    function save(){
      csv('behaviall-comparison',['run_id','clip_id','recording_id','entity_id','start_s','end_s','group_id','condition','observed_s','complete','predicted','probability_B','fold',...states.map(s=>s+' (%)')],clips.map(c=>{
        const f=forecasts.get(c.id)
        return [run,c.id,c.s.rec,c.entity,seconds(c.a),seconds(c.b),c.s.group,c.s.side,seconds(c.observed),c.complete,f?letters[f.guess]:'',f?.p,f?.fold,...c.shares.map(p=>c.observed?100*p:'')]
      }))
    }
    actions(host,{save,results(){StudyResults.open(ctx,result,run,data=>StudyResults.show(host.querySelector('.st-external'),data,result,ctx.pick))}})
    return function predict(){
      const box=host.querySelector('.st-score')
      box.textContent='Calculating held-out predictions...'
      schedule(result,ctx,score=>{
        if(score.reason){box.textContent=score.reason;return}
        forecasts=new Map(score.predictions.map(p=>[p.id,p]))
        const errors=clips.filter(c=>{const f=forecasts.get(c.id);return f&&f.guess!==f.side})
        box.innerHTML=`<div class="st-line"><strong>Balanced accuracy ${pct(score.accuracy)}</strong><span>A ${pct(score.rates[0])} | B ${pct(score.rates[1])} | ${forecasts.size} scored</span>${errors.length?button('errors','Inspect errors ('+errors.length+')'):''}</div>
          <p>Average of the two label recalls. Constant prediction: 50%. Letters show predictions. Orange marks errors. ${opts.target==='source'?'Five time blocks, one neighboring clip excluded on each side. Applies only to these recordings.':'Held-out groups. The same group never appears in training and testing within a fold.'} Fixed clusters, exploratory score.</p>`
        for(const b of bars.querySelectorAll('[data-bin]')){
          const c=clips[+b.dataset.bin],p=forecasts.get(c.id)
          if(!p)continue
          b.classList.toggle('st-error',p.side!==p.guess)
          b.querySelector('small').textContent=letters[p.guess]+' '+seconds(c.a)
        }
        if(current!==null)describe(current)
        actions(box,{errors(){ctx.pick(errors.flatMap(c=>c.items))}})
      })
    }
  }
  function dashboard(host,ctx){
    const {opts,runs,plan,rows}=ctx
    const matched=common(rows,runs)
    const controls=`<div class="st-line"><label>Clip duration (s)<input id="st-seconds" type="number" min=".000001" step="any" value="${opts.seconds}"></label>
      ${picker('st-predict-target','Predict',[['condition','A/B condition'],['source','Video source']],opts.target)+picker('st-input','Predict from',[['shares','State shares'],['both','Shares + transitions']],opts.order?'both':'shares')}
      ${button('update','Update')}${button('predict','Run quick check','action')}</div>
      <p>${matched.length/runs.length} matched observations${runs.length>1?' | '+(rows.length-matched.length)+' unmatched assignments excluded':''}. Regularized logistic regression on complete clips. Use independent group IDs for condition prediction.</p>`
    host.innerHTML=card('A/B comparison',controls)+'<div class="st-lineup"></div>'
    const body=host.lastElementChild
    let runChecks=[]
    function paint(){
      opts.cancel?.()
      const controller=new AbortController()
      opts.cancel=()=>controller.abort()
      controller.signal.addEventListener('abort',()=>ctx.signal.removeEventListener('abort',opts.cancel),{once:true})
      ctx.signal.addEventListener('abort',opts.cancel,{once:true})
      body.replaceChildren()
      runChecks=[]
      try{
        const sec=+host.querySelector('#st-seconds').value
        if(!Number.isFinite(sec)||sec<.000001)throw Error('Enter a positive clip duration.')
        opts.seconds=sec
        opts.target=host.querySelector('#st-predict-target')?.value||opts.target
        opts.order=host.querySelector('#st-input').value==='both'
        if(!matched.length)throw Error('No common observations for these models and filters.')
        for(const run of runs){
          const data=matched.filter(r=>r.run===run)
          const states=[...ctx.data.names.get(BehaviorData.key(ctx.layer,run))]
          const result=analyze(data,plan,sec,states)
          if(!result.clips.length)throw Error('No matching labeled intervals. Check the recording and target.')
          const panel=document.createElement('section')
          panel.className='study-card'
          body.append(panel)
          runChecks.push(runPanel(panel,{...ctx,signal:controller.signal},result,run))
        }
      }catch(err){body.textContent=err.message;runChecks=[]}
    }
    actions(host.firstElementChild,{update:paint,predict(){paint();runChecks.forEach(fn=>fn())}})
    for(const e of host.querySelectorAll('#st-predict-target,#st-input,#st-seconds'))e.onchange=paint
    paint()
  }
  return {dashboard}
}

function render(host, ctx) {
  if (!ctx.controls) return
  const { controls, plan, ui, replacePlan, selectedRows } = ctx
  const editor = createLabelEditor(ctx)
  const { h, actions, button } = ui
  const title = plan ? h(plan.names.A + ' vs ' + plan.names.B) : 'Custom conditions'
  const summary = plan
    ? plan.segments.length + ' intervals | Times relative to recording start'
    : 'Assign recordings or time intervals to two groups.'
  controls.hidden = false
  controls.innerHTML = `<div class="st-line">
    <div><b>${title}</b><p>${summary}</p></div>
    ${plan ? button('export', 'Export labels') : ''}
    <button class="action" id="edit-labels">${plan ? 'Edit labels' : 'Define conditions'}</button>
  </div>`
  actions(controls, {export: () => editor.exportFile(plan)})
  controls.querySelector('#edit-labels').onclick = () => {
    editor.open(ctx.data, plan, selectedRows(), replacePlan)
  }
  if (plan) {
    createDashboard(ctx).dashboard(host, ctx)
  } else {
    host.innerHTML = '<section class="study-card"><h2>Quick analysis</h2><p>Choose groups to compare state shares or run a prediction check. This leaves saved results unchanged.</p></section>'
  }
}

export default { render, renderQuick: render }

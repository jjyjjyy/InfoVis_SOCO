function signalValue(values,lo,hi,metric){
  if(lo<0||hi>values.length||hi<=lo)return null
  const rms=metric==='rms'
  let sum=0
  for(let i=lo;i<hi;i++){
    const x=values[i]
    if(!Number.isFinite(x))return null
    sum+=rms?x*x:x
  }
  const mean=sum/(hi-lo)
  return rms?Math.sqrt(mean):mean
}

function signalWindows(rows,source,channel,metric){
  const tick=t=>Math.round((t-source.origin_us)*source.rate/1e6)
  const result=[]
  for(const row of rows){
    if(row.recording_id!==source.recording_id)continue
    const value=signalValue(source.channels[channel],tick(row.start_us),tick(row.end_us),metric)
    if(value!==null)result.push({row,value})
  }
  return result
}

function byCluster(windows,run){
  const states=new Map()
  let total=0
  for(const {row,value} of windows){
    const code=row.states[run]
    if(!states.has(code))states.set(code,{code,ids:[],sum:0})
    const group=states.get(code)
    group.ids.push(row.id)
    group.sum+=value
    total+=value
  }
  return [...states.values()].sort((a,b)=>a.code-b.code).map(({code,ids,sum})=>{
    const n=ids.length,others=windows.length-n
    const mean=sum/n,reference=others?(total-sum)/others:null
    return {code,ids,mean,others,reference,delta:others?mean-reference:null}
  })
}

function behaviorRuns(rows,run){
  const result=[]
  let prev
  for(const row of rows){
    const code=row.states[run]
    const contiguous=prev&&prev.entity_id===row.entity_id&&prev.recording_id===row.recording_id&&prev.end_us===row.start_us
    if(!contiguous||prev.states[run]!==code)result.push({code,row,edge:contiguous?prev.id:null})
    prev=row
  }
  return result
}

function patternStarts(runs,pattern,scope,edges){
  const anchors=[]
  if(!pattern.length)return anchors
  for(let i=0;i<runs.length;i++){
    const {row,edge}=runs[i]
    if(edge===null||!scope.has(row.id)||edges&&!edges.has(edge))continue
    if(pattern.every((code,j)=>runs[i+j]?.code===code&&runs[i+j].edge!==null))anchors.push(row)
  }
  return anchors
}

function signalQuantile(sorted,q){
  const t=q*(sorted.length-1),a=Math.floor(t)
  return sorted[a]+(sorted[Math.ceil(t)]-sorted[a])*(t-a)
}

function alignedSignal(anchors,source,channel,metric,radius){
  const {rate,origin_us}=source
  const values=source.channels[channel]
  const bins=Math.min(rate,20)
  const ranges=Array.from({length:2*radius*bins},(_,i)=>{
    const start=Math.round((i/bins-radius)*rate),end=Math.round(((i+1)/bins-radius)*rate)
    return {start,end}
  })
  const trials=[]
  for(const row of anchors){
    if(row.recording_id!==source.recording_id)continue
    const at=Math.round((row.start_us-origin_us)*rate/1e6)
    if(at<radius*rate||at+radius*rate>values.length)continue
    const signal=[]
    for(const {start,end} of ranges){
      const value=signalValue(values,at+start,at+end,metric)
      if(value===null)break
      signal.push(value)
    }
    if(signal.length===ranges.length)trials.push({id:row.id,second:at/rate,signal})
  }
  const points=trials.length?ranges.map(({start,end},i)=>{
    const sorted=trials.map(trial=>trial.signal[i]).sort((a,b)=>a-b)
    return {left:start/rate,right:end/rate,time:(start+end)/(2*rate),
      mean:sorted.reduce((a,b)=>a+b,0)/sorted.length,
      q25:signalQuantile(sorted,.25),q75:signalQuantile(sorted,.75)}
  }):[]
  return {points,trials,eligible:anchors.length,bins}
}

function signalNode(tag,cls,text){
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text!=null)node.textContent=text
  return node
}
function signalButton(text,fn,cls='light'){
  const b=signalNode('button',cls,text)
  b.type='button'
  b.onclick=fn
  return b
}
function signalSelect(label,items,value,change){
  const wrap=signalNode('label','',label),sel=signalNode('select')
  sel.setAttribute('aria-label',label)
  for(const [key,name] of items)sel.add(new Option(name,String(key),false,String(key)===String(value)))
  sel.onchange=()=>change(sel.value)
  wrap.append(sel)
  return wrap
}
const signalNumber=v=>v==null?'-':String(Number(v.toPrecision(4)))
const signalClock=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')

function signalImport(host,ctx,recording,source){
  const shared=ctx.data.signals
  const ep=ctx.time.ep
  const info=signalNode(source?'details':'div','signal-source')
  info.append(signalNode(source?'summary':'strong','',source?'Source | '+recording.name+' | '+source.rate+' Hz | '+source.unit:'No signal data for '+recording.name))
  if(!source)info.append(signalNode('div','mod-caption','Load a signal recorded at the same time as this behavior.'))
  const bar=signalNode('div','mod-bar')
  const input=signalNode('input')
  input.type='file'
  input.accept='.csv,text/csv'
  input.hidden=true
  const error=signalNode('div','signal-warning')
  error.setAttribute('role','alert')
  const upload=signalButton(source?'Replace CSV':'Load CSV',()=>input.click(),source?'light':'action')
  input.onchange=async()=>{
    const file=input.files[0]
    if(!file)return
    upload.disabled=true
    error.textContent=''
    try{await shared.load(ep,file,ctx.signal)}
    catch(e){error.textContent=e.message}
    finally{upload.disabled=false;input.value=''}
  }
  bar.append(upload,signalButton('CSV template',()=>ctx.exportRows('signal-template',[...shared.columns,'CH1'],[[recording.recording_id,0,'','','']])),input)
  if(source)bar.append(signalButton('Detach',()=>shared.clear(ep)))
  const format=signalNode('details','signal-format')
  format.append(signalNode('summary','', 'CSV format'),
    signalNode('code','',recording.recording_id),
    signalNode('div','','Use this recording ID in every row. Enter clip_s from 0 or source_s from '+recording.origin_us/1e6+' s. The end time is excluded.'),
    signalNode('div','','One row per sample. Set rate_hz and unit. Rename CH1 or add channel columns. Keep missing samples blank.'),
    signalNode('div','','Choose the correct channel for each subject. Data stays in this tab until you detach it or reload.'))
  info.append(bar,error,format)
  host.append(info)
  if(!source){
    const hints=signalNode('div','signal-hints')
    for(const [name,detail] of [['By cluster','Mean or RMS amplitude for each state and its difference from the remaining windows.'],['Pattern onset','Align the signal to entry into a state or the start of a sequence of up to three states.']]){
      const row=signalNode('div')
      row.append(signalNode('strong','',name),signalNode('div','mod-caption',detail))
      hints.append(row)
    }
    host.append(hints)
  }
}

function signalTable(node,ctx,groups,scale,unit){
  const table=signalNode('div','signal-table')
  const head=signalNode('div','signal-row')
  for(const name of ['State',(ctx.session.settings.metric==='mean'?'Mean':'RMS')+' ('+unit+')','Change vs rest','n'])head.append(signalNode('span','',name))
  table.append(head)
  const current=new Map()
  for(const g of groups){
    const b=signalButton('',()=>ctx.selection.set(g.ids,'Signal | '+ctx.names[g.code]),'signal-row')
    const color=ctx.colors[g.code]
    const delta=signalNode('span','signal-delta',(g.delta>0?'+':'')+signalNumber(g.delta))
    if(g.delta!=null){
      const bar=signalNode('i')
      bar.style.width=(50*Math.abs(g.delta)/(scale||1))+'%'
      bar.style[g.delta<0?'right':'left']='50%'
      bar.style.background=color
      delta.append(bar)
    }
    b.title=g.others?'Other windows | '+signalNumber(g.reference)+' '+unit+' | n = '+g.others:'No other state in this sample'
    b.style.setProperty('--state',color)
    b.classList.toggle('marked',g.ids.some(id=>ctx.selection.ids.has(id)))
    b.append(signalNode('span','',ctx.names[g.code]),signalNode('span','',signalNumber(g.mean)),delta,signalNode('span','',g.ids.length))
    for(const id of g.ids)current.set(id,b)
    table.append(b)
  }
  node.append(table)
  return id=>{
    table.querySelector('[aria-current]')?.removeAttribute('aria-current')
    current.get(id)?.setAttribute('aria-current','true')
  }
}

function signalTrace(node,ctx,result,domain,radius,axis,color){
  const {points,trials}=result
  const svg=signalNode('div','signal-trace')
  const [min,max]=domain
  const x=t=>66+(t+radius)*338/(2*radius)
  const y=v=>139-(v-min)*116/(max-min)
  const coords=(rows,key)=>rows.map(r=>x(r.time)+','+y(r[key])).join(' ')
  const path=(args,cls)=>`<path class="${cls}" d="${args}"/>`
  let body=''
  for(let i=0;i<3;i++){
    const v=min+(max-min)*i/2
    body+=path('M66 '+y(v)+'h338','signal-grid')+`<text x="60" y="${y(v)+4}" text-anchor="end">${signalNumber(v)}</text>`
  }
  for(const t of [-radius,-radius/2,0,radius/2,radius]){
    body+=`<text x="${x(t)}" y="155" text-anchor="middle">${t}</text>`
  }
  body+=path('M'+x(0)+' 17V139','signal-zero')
  if(trials.length>1)body+=`<polygon points="${coords(points,'q25')} ${coords([...points].reverse(),'q75')}"/>`
  body+=`<polyline points="${coords(points,'mean')}"/><text x="66" y="12"></text><text x="235" y="175" text-anchor="middle">Time from pattern onset (s)</text>`
  for(const p of points){
    body+=`<rect x="${x(p.left)}" y="17" width="${x(p.right)-x(p.left)}" height="122" fill="transparent"><title>${signalNumber(p.left)} to ${signalNumber(p.right)} s | Mean ${signalNumber(p.mean)} | Q1-Q3 ${signalNumber(p.q25)}-${signalNumber(p.q75)}</title></rect>`
  }
  svg.innerHTML=`<svg viewBox="0 0 415 181" role="img">${body}</svg>`
  svg.querySelector('text[y="12"]').textContent=axis
  svg.querySelector('svg').setAttribute('aria-label',axis+' relative to pattern onset in seconds')
  svg.style.setProperty('--state',color)
  const actions=signalNode('div','mod-bar')
  actions.append(signalButton('Select onsets',()=>ctx.selection.set(trials.map(t=>t.id),'Pattern onsets')))
  const list=signalNode('select')
  list.setAttribute('aria-label','Replay onset')
  list.add(new Option('Jump to onset...',''))
  for(const trial of trials)list.add(new Option(signalClock(trial.second),String(trial.id)))
  list.onchange=()=>{if(list.value!=='')ctx.time.seek(+list.value)}
  actions.append(list)
  node.append(svg,actions)
  const ids=new Set(trials.map(t=>t.id))
  return id=>{list.value=ids.has(id)?String(id):''}
}

function signalPattern(ctx,method,runs,scope,edges){
  const key=ctx.layer+'#'+method.run_id
  const saved=ctx.session.settings.patterns?.[key]
  const valid=Array.isArray(saved)&&saved.length>0&&saved.length<=3&&saved.every((code,i)=>
    Number.isInteger(code)&&ctx.names[code]!=null&&code!==saved[i-1])
  if(valid)return {key,codes:saved}
  const counts=ctx.names.map(()=>0)
  for(const r of runs){
    if(r.edge!==null&&scope.has(r.row.id)&&(!edges||edges.has(r.edge)))counts[r.code]++
  }
  return {key,codes:[counts.indexOf(Math.max(...counts))]}
}

function signalControls(node,ctx,pattern){
  const {key,codes}=pattern
  const row=signalNode('div','mod-bar signal-pattern')
  for(let i=0;i<3&&i<=codes.length;i++){
    const items=ctx.names.map((name,code)=>[code,name]).filter(([code])=>code!==codes[i-1])
    if(i)items.unshift([-1,'End'])
    row.append(signalSelect(['Starts in','State 2','State 3'][i],items,codes[i]??-1,v=>{
      const next=codes.slice(0,i)
      if(+v>=0)next.push(+v)
      const settings=ctx.session.settings
      ctx.session.save({...settings,patterns:{...settings.patterns,[key]:next}})
    }))
  }
  node.append(row)
}

function drawSignals(host,ctx){
  const ep=ctx.time.ep
  const recording=ctx.data.recordings[ep]
  const source=ctx.data.signals.get(ep)
  host.replaceChildren()
  signalImport(host,ctx,recording,source)
  if(!source)return
  const settings=ctx.session.settings
  const channel=Math.max(0,source.names.indexOf(settings.channels?.[recording.recording_id]))
  const metric=settings.metric==='mean'?'mean':'rms'
  const measure=metric==='rms'?'RMS':'Mean'
  const onset=settings.chart==='onset'
  const radius=[1,2,5,10].includes(settings.radius)?settings.radius:5
  const save=patch=>ctx.session.save({...settings,...patch})
  const bar=signalNode('div','mod-bar')
  bar.append(signalSelect('View',[['clusters','By cluster'],['onset','Pattern onset']],onset?'onset':'clusters',v=>save({chart:v})),
    signalSelect('Channel',source.names.map(name=>[name,name]),source.names[channel],v=>save({channels:{...settings.channels,[recording.recording_id]:v}})),
    signalSelect('Measure',[['rms','RMS'],['mean','Mean']],metric,v=>save({metric:v})))
  if(onset)bar.append(signalSelect('Window',[1,2,5,10].map(r=>[r,'+/-'+r+' s']),radius,v=>save({radius:+v})))
  host.append(bar)
  const scope=new Set(ctx.scope.ids)
  const rows=ctx.data.query({ep,ids:null})
  const selected=rows.filter(r=>scope.has(r.id))
  const hint=t=>host.append(signalNode('div','mod-caption',t))
  if(!selected.length){
    hint('No windows from this recording in the active sample.')
    return
  }
  const desc=ctx.layer+' | '+ctx.subject
  const base=[recording.recording_id,selected[0].entity_id,source.names[channel],source.unit,source.rate,metric]
  const header=['recording_id','entity_id','channel','unit','rate_hz','metric','run_id']
  const output=[],cursors=[]
  const grid=signalNode('div','signal-columns')
  function panel(method){
    const node=signalNode('div','signal-result')
    node.append(signalNode('strong','',method.name))
    grid.append(node)
    return node
  }
  if(!onset){
    const windows=signalWindows(selected,source,channel,metric)
    hint(desc+' | '+windows.length+' / '+selected.length+' complete '+ctx.data.step+' s windows. '+measure+' per window. Change = state mean - mean of all other windows. n = windows.')
    if(!windows.length){
      hint('No complete signal windows. Check for missing samples or choose a different channel.')
      return
    }
    const data=ctx.methods.map(m=>byCluster(windows,m.run_id))
    const scale=Math.max(0,...data.flat().map(g=>Math.abs(g.delta||0)))
    header.push('state','n_windows','state_mean','other_windows','other_mean','delta')
    ctx.methods.forEach((method,i)=>{
      cursors.push(signalTable(panel(method),ctx,data[i],scale,source.unit))
      for(const g of data[i])output.push([...base,method.run_id,ctx.names[g.code],g.ids.length,g.mean,g.others,g.reference??'',g.delta??''])
    })
  }else{
    const data=ctx.methods.map(method=>{
      const runs=behaviorRuns(rows,method.run_id)
      const pattern=signalPattern(ctx,method,runs,scope,ctx.scope.edges)
      const starts=patternStarts(runs,pattern.codes,scope,ctx.scope.edges)
      return {method,pattern,result:alignedSignal(starts,source,channel,metric,radius)}
    })
    hint(desc+' | 0 s = start of the first state. Repeats count once. Selection limits onset times only.')
    hint((ctx.methods.length>1?'Each model finds its own onsets. ':'')+'Event average | '+measure+' | '+data[0].result.bins+' bins/s | Shading = middle 50% of events.')
    const points=data.flatMap(d=>d.result.points)
    let domain
    if(points.length){
      const lo=Math.min(...points.map(p=>Math.min(p.q25,p.mean)))
      const hi=Math.max(...points.map(p=>Math.max(p.q75,p.mean)))
      const pad=(hi-lo||Math.abs(hi)||1)*.08
      domain=[metric==='rms'?Math.max(0,lo-pad):lo-pad,hi+pad]
    }
    header.push('pattern','eligible','complete','bin_start_s','bin_end_s','mean','q25','q75')
    for(const {method,pattern,result} of data){
      const node=panel(method)
      signalControls(node,ctx,pattern)
      const n=result.trials.length
      node.append(signalNode('div','mod-caption',n+' / '+result.eligible+' onsets with full signal'))
      if(!n){
        node.append(signalNode('div','mod-caption',result.eligible?'Try a shorter window or check for missing samples.':'No confirmed start of this pattern in the sample.'))
        continue
      }
      const axis=measure+' ('+source.unit+')'
      cursors.push(signalTrace(node,ctx,result,domain,radius,axis,ctx.colors[pattern.codes[0]]))
      const names=pattern.codes.map(c=>ctx.names[c]).join(' -> ')
      for(const p of result.points)output.push([...base,method.run_id,names,result.eligible,n,p.left,p.right,p.mean,p.q25,p.q75])
    }
  }
  host.append(grid)
  if(output.length)bar.append(signalButton('CSV',()=>ctx.exportRows(onset?'signal-onset':'signal-clusters',header,output)))
  const locate=()=>cursors.forEach(c=>c(ctx.time.id))
  locate()
  return locate
}

export default {
  render(host,ctx){
    let locate=drawSignals(host,ctx)
    ctx.events.subscribe('time',()=>locate?.())
    ctx.events.subscribe('signals',e=>{if(e.detail===ctx.time.ep)locate=drawSignals(host,ctx)})
  }
}

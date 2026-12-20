function videoPlan(data,settings){
  const {recordings,step}=data
  const choose=(value,fallback)=>Number.isInteger(value)&&recordings[value]?value:fallback
  const find=(name,fallback)=>choose(recordings.findIndex(rec=>rec.name===name),fallback)
  const a=choose(settings.a,find('250807_cage5',0))
  const second=choose(settings.b,find('250807_cage6',1))
  const b=a===second?(a+1)%recordings.length:second
  const spans=[a,b].map((ep,side)=>{
    const rec=recordings[ep],duration=rec.duration_us/1e6
    const field=side?'rangeB':'rangeA'
    const range=duration<=600?'full':['first','last','full'].includes(settings[field])?settings[field]:side?'last':'first'
    const length=range==='full'?duration:Math.floor(600/step)*step
    return {ep,range,field,rec,length,offset:range==='last'?duration-length:0}
  })
  const options=Math.min(...spans.map(s=>s.length))<=90?[6,12,15]:[10,15,30,60]
  const seconds=options.includes(settings.seconds)?settings.seconds:options.includes(30)?30:options[0]
  const order=settings.order===true
  return {a,b,spans,order,seconds,options,step}
}

function videoBins(ctx,plan){
  const {spans,step,seconds}=plan
  const grid=spans.map(({ep,length,offset,rec},side)=>{
    const count=Math.ceil(length/seconds)
    return Array.from({length:count},(_,index)=>{
      const start=offset+index*seconds,end=offset+Math.min(length,(index+1)*seconds)
      return {ep,index,side,start,end,origin:rec.origin_us/1e6,fold:Math.floor(5*index/count),rows:[]}
    })
  })
  for(let side=0;side<2;side++){
    const {ep,offset,rec,length}=spans[side]
    const start_us=rec.origin_us+offset*1e6
    for(const row of ctx.data.query({ep,start_us,end_us:start_us+length*1e6})){
      const bin=grid[side][Math.floor((row.start_us-start_us)/(seconds*1e6))]
      if(bin&&row.ep===ep&&row.end_us<=rec.origin_us+bin.end*1e6)bin.rows.push(row)
    }
  }
  return grid.flat().map(bin=>{
    const rows=bin.rows.sort((a,b)=>a.start_us-b.start_us)
    const complete=bin.end-bin.start===seconds&&rows.length*step===seconds&&
      rows.every((r,i)=>r.start_us===spans[bin.side].rec.origin_us+(bin.start+i*step)*1e6&&r.end_us-r.start_us===step*1e6)
    return {...bin,complete,ids:rows.map(r=>r.id)}
  })
}

function videoVector(bin,run,size,order){
  const counts=Array(size).fill(0)
  const edges=order?Array(size*size).fill(0):[]
  let previous,links=0
  for(const r of bin.rows){
    const code=r.states[run]
    if(!Number.isInteger(code)||code<0||code>=size)throw Error('Missing cluster assignment')
    counts[code]++
    if(order&&previous?.end_us===r.start_us){
      edges[previous.states[run]*size+code]++
      links++
    }
    previous=r
  }
  const shares=counts.map(n=>n/Math.max(1,bin.rows.length))
  return {...bin,shares,x:shares.concat(edges.map(n=>n/Math.max(1,links))),prediction:null}
}

function videoSplit(bins,fold){
  const bounds=[0,1].map(side=>{
    const at=bins.filter(b=>b.fold===fold&&b.side===side).map(b=>b.index)
    return [Math.min(...at)-1,Math.max(...at)+1]
  })
  const train=bins.filter(b=>b.complete&&(b.index<bounds[b.side][0]||b.index>bounds[b.side][1]))
  return {train,test:bins.filter(b=>b.complete&&b.fold===fold)}
}

function videoFit(train){
  const sizes=[0,1].map(side=>train.filter(b=>b.side===side).length)
  if(Math.min(...sizes)<2)return null
  const weights=new Float64Array(train[0].x.length),gradient=new Float64Array(weights.length)
  let intercept=0
  const score=x=>{
    let z=intercept
    for(let i=0;i<x.length;i++)z+=x[i]*weights[i]
    return 1/(1+Math.exp(-z))
  }
  for(let epoch=0;epoch<120;epoch++){
    gradient.fill(0)
    let offset=0
    for(const {x,side} of train){
      const residual=(score(x)-side)*.5/sizes[side]
      offset+=residual
      for(let i=0;i<x.length;i++)gradient[i]+=residual*x[i]
    }
    intercept-=offset
    for(let i=0;i<weights.length;i++)weights[i]-=gradient[i]+.01*weights[i]
  }
  return score
}

function videoResults(bins,method,size,order){
  const clips=bins.map(b=>videoVector(b,method.run_id,size,order))
  for(let fold=0;fold<5;fold++){
    const {train,test}=videoSplit(clips,fold)
    const score=videoFit(train)
    if(!score)continue
    for(const b of test){
      b.probability=score(b.x)
      b.prediction=Number(b.probability>.5)
    }
  }
  const rows=[0,1].map(side=>{
    const all=clips.filter(b=>b.side===side)
    const scored=all.filter(b=>b.prediction!=null)
    const correct=scored.filter(b=>b.prediction===side).length
    const observations=all.reduce((total,c)=>total+c.ids.length,0)
    const composition=Array.from({length:size},(_,i)=>observations?
      all.reduce((sum,c)=>sum+c.shares[i]*c.ids.length,0)/observations:null)
    return {all,correct,total:scored.length,rate:scored.length?correct/scored.length:null,composition,observations}
  })
  const accuracy=rows.every(r=>r.total)?(rows[0].rate+rows[1].rate)/2:null
  const differences=rows.every(r=>r.observations)?rows[0].composition.map((a,i)=>{
    const b=rows[1].composition[i]
    return {code:i,a,b,delta:b-a}
  }).sort((x,y)=>Math.abs(y.delta)-Math.abs(x.delta)):[]
  return {method,clips,rows,accuracy,differences}
}

const videoEscape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const videoClock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const videoPct=x=>x==null?'-':(x*100).toFixed(1)+'%'
const videoLetter=x=>x==null?'-':x?'B':'A'

function videoChart(ctx,plan,result){
  const W=724,H=382,left=70,right=12,h=96
  const duration=Math.max(...plan.spans.map(s=>s.length))
  const scale=(W-left-right)/duration
  const text=(x,y,t,anchor='start',color='#4f625d',size=12,bold=false)=>
    `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${color}" font-weight="${bold?650:400}">${videoEscape(t)}</text>`
  let body=''
  for(const [side,row] of result.rows.entries()){
    const span=plan.spans[side],top=25+side*169,bottom=top+h
    const base=span.offset+span.rec.origin_us/1e6
    const range=videoClock(base)+' - '+videoClock(base+span.length)
    body+=text(6,15+side*169,'Video '+videoLetter(side),'start','#172e29',13,true)
    body+=text(left,15+side*169,span.rec.name+'   |   '+range)
    body+=text(W-right,15+side*169,row.total?row.correct+' / '+row.total+' correct':'No predictions','end','#205f50',12,true)
    for(const percent of [0,50,100]){
      const y=bottom-percent*h/100
      body+=text(left-8,y+4,percent+'%','end')+`<path d="M${left} ${y}H${W-right}" stroke="#dae5e2"/>`
    }
    body+=text(left-8,bottom+19,'Prediction','end')
    for(const b of row.all){
      const x=left+(b.start-span.offset)*scale,w=(b.end-b.start)*scale
      const margin=Math.min(1,w*.08),width=w-2*margin
      const name=videoLetter(b.side)+' | '+videoClock(b.origin+b.start)+' - '+videoClock(b.origin+b.end)
      const tip=[name,b.ids.length*plan.step+' s observed']
      let shapes='',y=bottom
      for(const [code,value] of b.shares.entries()){
        if(!value)continue
        y-=value*h
        tip.push(ctx.names[code]+' '+videoPct(value))
        shapes+=`<rect x="${x+margin}" y="${y}" width="${width}" height="${value*h}" fill="${videoEscape(ctx.colors[code])}"/>`
      }
      const scored=b.prediction!=null,correct=b.prediction===b.side
      const fill=scored?correct?'#d8ebe3':'#f6d9c8':'#e8edeb'
      tip.push(scored?'Predicted '+videoLetter(b.prediction)+' | P(B) '+videoPct(b.probability):'Not scored')
      shapes+=`<rect x="${x+margin}" y="${bottom+5}" width="${width}" height="19" rx="1" fill="${fill}"/>`
      if(width>=9)shapes+=text(x+w/2,bottom+19,videoLetter(b.prediction),'middle',!scored?'#657571':correct?'#135444':'#983e12',Math.min(width,12),true)
      if(!b.complete)shapes+=`<rect x="${x+margin}" y="${top}" width="${width}" height="${h}" fill="none" stroke="#61736d" stroke-dasharray="3 3"/>`
      const selected=b.ids.some(id=>ctx.selection.ids.has(id))
      const attr=b.ids.length?`data-vbin="${side}-${b.index}" role="button" tabindex="0" aria-label="${videoEscape(tip.join(', '))}"`:''
      body+=`<g ${attr}><title>${videoEscape(tip.join('\n'))}</title>${shapes}<rect class="vc-frame" x="${x+margin}" y="${top}" width="${width}" height="${h+24}" stroke="${selected?'#0c2720':'none'}" stroke-width="2" fill="transparent"/></g>`
    }
  }
  const spacing=[10,15,30,60,120,300,600].find(v=>duration/v<=10)||Math.ceil(duration/8)
  const ticks=Array.from({length:Math.ceil(duration/spacing)},(_,i)=>i*spacing).filter(v=>duration-v>=spacing*.6)
  for(const t of [...ticks,duration])body+=text(left+t*scale,H-26,videoClock(t),t===duration?'end':'middle')
  body+=text(W/2,H-5,'Elapsed time in the selected video segments (min:sec)','middle','#273c36',13)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="State share and predicted video by clip" font-family="Arial, sans-serif">${body}</svg>`
}

function videoSave(ctx,plan,result,svg,format){
  const name='video-comparison-'+result.method.run_id.split('/').pop()
  const labels=ctx.names.map((n,i)=>({name:n,color:ctx.colors[i]}))
  const title=result.method.name+' | '+ctx.subject+' | '+plan.seconds+' s clips | Balanced accuracy '+videoPct(result.accuracy)
  const height=480+Math.ceil(labels.length/4)*21
  const legend=labels.map((l,i)=>{
    const x=12+(i%4)*179,y=460+Math.floor(i/4)*21
    return `<rect x="${x}" y="${y-10}" width="10" height="10" fill="${videoEscape(l.color)}"/><text x="${x+14}" y="${y}">${videoEscape(l.name)}</text>`
  }).join('')
  const chart=`<svg xmlns="http://www.w3.org/2000/svg" width="748" height="${height}" font-family="Arial, sans-serif" font-size="12" fill="#213931"><rect width="100%" height="100%" fill="white"/><text x="12" y="18" font-size="14">${videoEscape(title)}</text><text x="12" y="38">State share${plan.order?' + transitions':''} | Prediction: green = correct, orange = incorrect, gray = unscored</text><g transform="translate(12,50)">${svg.innerHTML}</g>${legend}<text x="12" y="${height-10}">Within these recordings only | Five time blocks | One clip excluded on either side</text></svg>`
  const download=blob=>{
    if(!blob)return
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name+'.'+format
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  const blob=new Blob([chart],{type:'image/svg+xml;charset=utf-8'})
  if(format==='svg')return download(blob)
  const image=new Image()
  image.onload=()=>{
    const canvas=document.createElement('canvas')
    canvas.width=1496
    canvas.height=height*2
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
    URL.revokeObjectURL(image.src)
    canvas.toBlob(download)
  }
  image.onerror=()=>URL.revokeObjectURL(image.src)
  image.src=URL.createObjectURL(blob)
}

function videoControls(plan,recordings){
  const select=(key,label,value,options)=>`<label>${label}<select data-vkey="${key}">${options.map(([id,name])=>
    `<option value="${id}" ${id===value?'selected':''}>${videoEscape(name)}</option>`).join('')}</select></label>`
  const videos=recordings.map((rec,i)=>[i,rec.name])
  const ranges=[['first','First 10 min'],['last','Last 10 min'],['full','Full video']]
  return plan.spans.map(({ep,range,rec,field},i)=>
    select(i?'b':'a','Video '+videoLetter(i),ep,videos)+(rec.duration_us>600e6?select(field,videoLetter(i)+' segment',range,ranges):'')
  ).join('')+select('seconds','Clip duration',plan.seconds,plan.options.map(t=>[t,t+' s']))+
    select('order','Predict from',plan.order?1:0,[[0,'State shares'],[1,'Shares + transitions']])
}

function videoCSV(ctx,plan,results){
  const columns=['dataset','layer','subject','run','features','clip_s','video','recording_id','start_s','end_s','observed_s','complete','test_fold','predicted','probability_B','balanced_accuracy',...ctx.names.map(n=>n+' (%)')]
  const rows=results.flatMap(r=>r.clips.map(b=>[ctx.data.dataset,ctx.layer,ctx.subject,r.method.run_id,plan.order?'shares+transitions':'shares',plan.seconds,
    videoLetter(b.side),plan.spans[b.side].rec.recording_id,b.origin+b.start,b.origin+b.end,b.ids.length*plan.step,b.complete,
    b.prediction==null?'':b.fold+1,b.prediction==null?'':videoLetter(b.prediction),b.probability??'',r.accuracy??'',...b.shares.map(v=>b.ids.length?v*100:'')]))
  ctx.exportRows('video-comparison',columns,rows)
}

function videoDifferences(ctx,result,step){
  if(!result.differences.length)return ''
  const items=result.differences.map(({code,a,b,delta})=>`<tr>
    <th scope="row"><i style="background:${videoEscape(ctx.colors[code])}"></i> ${videoEscape(ctx.names[code])}</th>
    <td>${videoPct(a)}</td><td>${videoPct(b)}</td><td>${delta>0?'+':''}${(delta*100).toFixed(1)} pp</td>
  </tr>`).join('')
  const {code,a,b}=result.differences[0]
  return `<details class="vc-deltas"><summary>State shares | Largest difference | ${videoEscape(ctx.names[code])} | A ${videoPct(a)} vs B ${videoPct(b)}</summary>
    <table><thead><tr><th>State</th><th>A | ${result.rows[0].observations*step} s</th><th>B | ${result.rows[1].observations*step} s</th><th>B - A</th></tr></thead><tbody>${items}</tbody></table>
    <p>Share of all observed time, including partial clips. Differences are in percentage points (pp).</p></details>`
}

function videoGuide(){
  return `<details><summary>How to read this dashboard</summary>
    <p><b>State shares</b> Rows A and B share an elapsed time axis. Each bar covers one clip. The thickness of a color is the share of observed time in that state. Row labels use the source recording clock. Select a bar to inspect the video and skeleton.</p>
    <p><b>Prediction</b> The letter below each bar is the predicted source. Green marks a correct prediction and orange marks an error. P(B) is the estimated probability of video B. The model chooses B above 50% and A otherwise. Partial clips contribute to state shares but are never used to train or score the classifier.</p>
    <p><b>Balanced accuracy</b> This is the mean of the two per-video correct classification rates. Always choosing one video scores 50%. Each clustering method is evaluated separately. The same state number can describe different behavior in different methods.</p>
    <p><b>Model inputs</b> The logistic regression gives the two videos equal weight. State shares uses only the time spent in each state. Shares + transitions adds the proportions of adjacent state pairs, including repeated states. Cluster assignments stay fixed.</p>
    <p><b>Evaluation</b> Each video is split into five consecutive blocks. The matching block from each video is held out in turn. Its neighboring clip on each side is also excluded from training. Results apply to these recordings. Animal identity and recording time may also explain the difference.</p>
  </details>`
}

function videoRender(host,ctx){
  const recs=ctx.data.recordings
  if(recs.length<2){
    host.textContent='Video comparison requires two different recordings.'
    return
  }
  const plan=videoPlan(ctx.data,ctx.session.settings)
  const bins=videoBins(ctx,plan)
  const results=ctx.methods.map(m=>videoResults(bins,m,ctx.names.length,plan.order))
  const map=new Map(bins.map(b=>[b.side+'-'+b.index,b]))
  const keyById=new Map(bins.flatMap(b=>b.ids.map(id=>[id,b.side+'-'+b.index])))
  const legend=ctx.names.map((name,i)=>`<span><i style="background:${videoEscape(ctx.colors[i])}"></i>${videoEscape(name)}</span>`).join('')
  host.classList.add('vc')
  host.innerHTML=`<style>
    .vc{font-size:13px;line-height:1.45;min-width:0;font-variant-numeric:tabular-nums}
    .vc .vc-flex,.vc .vc-key,.vc .vc-score{display:flex;align-items:center;gap:7px 13px;flex-wrap:wrap}
    .vc .vc-filters{align-items:end;margin-bottom:2px}
    .vc .vc-filters label{display:grid;gap:4px;min-width:0;font-size:12px;color:var(--muted)}
    .vc .vc-filters select{appearance:auto;max-width:190px;width:100%;color:var(--ink)}
    .vc .vc-score{border-top:1px solid var(--rule);padding:13px 0 5px}
    .vc .vc-score strong{font-size:16px;color:var(--ink);margin-right:auto}
    .vc .vc-score b{font-size:19px;letter-spacing:-.02em;color:var(--deep)}
    .vc .vc-key,.vc .vc-caption,.vc details{color:var(--muted);font-size:12px}
    .vc .vc-key span{display:inline-flex;gap:5px;align-items:center}
    .vc i{display:inline-block;width:11px;height:11px;border-radius:2px;flex:none}
    .vc .vc-bars svg{display:block;min-width:530px;width:100%;max-height:510px}
    .vc .vc-bars{overflow-x:auto;margin:12px 0 9px}
    .vc .vc-bars [data-vbin]{cursor:pointer;outline:none}
    .vc [data-vbin].current .vc-frame,.vc [data-vbin]:focus .vc-frame,.vc [data-vbin]:hover .vc-frame{stroke:#102e24;stroke-width:2.6}
    .vc .vc-read{background:var(--mint);border-radius:7px;padding:9px 12px;min-height:44px}
    .vc .vc-detail{flex:1;min-width:180px}
    .vc summary{cursor:pointer;color:var(--deep);font-weight:600}
    .vc .vc-deltas{padding:8px 0}
    .vc .vc-deltas table{width:100%;margin-top:9px;border-collapse:collapse}
    .vc .vc-deltas :is(td,th){padding:5px 8px;text-align:right;border-bottom:1px solid var(--rule)}
    .vc .vc-deltas th:first-child{text-align:left}
    .vc details p{margin:7px 0;line-height:1.65}
    .vc .vc-limit{color:var(--muted);margin-top:4px}
    .vc .vc-empty{padding:8px 0;color:var(--threshold)}
  </style><div class="vc-flex vc-filters">${videoControls(plan,recs)}<button class="light" data-vcsv>CSV</button></div>
    <div class="vc-caption">${videoEscape(ctx.subject)} | ${videoEscape(ctx.layer)} | One bar per ${plan.seconds} s clip. Select a bar to inspect the clip in the video.</div>
    <div class="vc-key">${legend}</div>
    <div class="vc-flex vc-read"><div class="vc-detail"></div><button class="action" data-vplay>Play clip</button></div>
    ${results.map((r,i)=>`<section data-vrun="${i}"><div class="vc-score"><strong>${videoEscape(r.method.name)}</strong>
      <span>Balanced accuracy <b>${videoPct(r.accuracy)}</b></span><button class="light" data-vsave="svg">SVG</button><button class="light" data-vsave="png">PNG</button></div>
      ${r.accuracy==null?'<div class="vc-empty">Too few complete clips from both videos. Try shorter clips or restore the full sample.</div>':''}
      <div class="vc-key"><span>Prediction</span><span><i style="background:#d8ebe3"></i>Correct</span><span><i style="background:#f6d9c8"></i>Incorrect</span><span><i style="background:#e8edeb"></i>Unscored</span> | 50% reference</div>
      <div class="vc-bars">${videoChart(ctx,plan,r)}</div>
      ${videoDifferences(ctx,r,plan.step)}
      <div class="vc-caption">Scored ${r.rows[0].total+r.rows[1].total} / ${bins.length} clips | Dashed outlines mark partial clips. Blank bars have no data in the current sample.</div>
    </section>`).join('')}
    <div class="vc-limit">The score measures how well clips from these two recordings can be distinguished. One recording per condition cannot establish a condition effect.</div>
    ${videoGuide()}`
  const detail=host.querySelector('.vc-detail'),play=host.querySelector('[data-vplay]')
  let current
  function sync(){
    const key=keyById.get(ctx.time.id)
    current=map.get(key)
    host.querySelectorAll('[data-vbin]').forEach(g=>g.classList.toggle('current',g.dataset.vbin===key))
    play.disabled=!current?.complete
    if(!current){
      detail.textContent='Select a bar to see its predicted source and play the clip.'
      return
    }
    const b=current
    const values=results.map(r=>{
      const c=r.rows[b.side].all[b.index]
      return r.method.name+' | '+(c.prediction==null?'Unscored':'Predicted '+videoLetter(c.prediction)+' | P(B) '+videoPct(c.probability))
    })
    detail.textContent='Video '+videoLetter(b.side)+' | '+videoClock(b.origin+b.start)+' - '+videoClock(b.origin+b.end)+'  |  '+values.join('  |  ')
  }
  sync()
  ctx.events.subscribe('time',sync)
  host.onchange=e=>{
    const field=e.target.dataset.vkey
    if(!field)return
    const {a,b,seconds,order,spans}=plan
    const next={a,b,seconds,order,rangeA:spans[0].range,rangeB:spans[1].range}
    next[field]=field.startsWith('range')?e.target.value:field==='order'?!!+e.target.value:+e.target.value
    if(next.a===next.b){
      if(field==='a')next.b=a
      else next.a=b
    }
    ctx.session.save(next)
  }
  host.onclick=e=>{
    const bar=e.target.closest('[data-vbin]'),save=e.target.closest('[data-vsave]')
    if(bar){
      const b=map.get(bar.dataset.vbin)
      ctx.selection.set(b.ids,'Video '+videoLetter(b.side)+' | '+videoClock(b.origin+b.start)+' - '+videoClock(b.origin+b.end))
    }else if(save){
      const section=save.closest('[data-vrun]')
      videoSave(ctx,plan,results[+section.dataset.vrun],section.querySelector('svg'),save.dataset.vsave)
    }else if(e.target.closest('[data-vcsv]'))videoCSV(ctx,plan,results)
    else if(e.target===play&&current?.complete)ctx.time.playClip(current.ids[0],current.ids.at(-1))
  }
  host.onkeydown=e=>{
    const bar=e.target.closest('[data-vbin]')
    if(bar&&['Enter',' '].includes(e.key)){
      e.preventDefault()
      bar.dispatchEvent(new MouseEvent('click',{bubbles:true}))
    }
  }
}

export default {render:videoRender}

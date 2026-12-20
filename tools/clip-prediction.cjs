const {fitLogistic} = require('../packages/data/predict.js')

function videoPlan(data,settings){
  const {recordings,step}=data
  const choose=(value,fallback)=>Number.isInteger(value)&&recordings[value]?value:fallback
  const a = choose(settings.a, 0)
  const second = choose(settings.b, 1)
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
  return {a,b,spans,seconds,options,step}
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

function videoVector(bin,run,size){
  const counts=Array(size).fill(0)
  for(const r of bin.rows){
    const code=r.states[run]
    if(!Number.isInteger(code)||code<0||code>=size)throw Error('Missing cluster assignment')
    counts[code]++
  }
  const shares=counts.map(n=>n/Math.max(1,bin.rows.length))
  return {...bin,shares,x:shares.slice(),prediction:null}
}

function videoSplit(bins,fold){
  const bounds=[0,1].map(side=>{
    const at=bins.filter(b=>b.fold===fold&&b.side===side).map(b=>b.index)
    return [Math.min(...at)-1,Math.max(...at)+1]
  })
  const train=bins.filter(b=>b.complete&&(b.index<bounds[b.side][0]||b.index>bounds[b.side][1]))
  return {train,test:bins.filter(b=>b.complete&&b.fold===fold)}
}

function videoResults(bins,method,size){
  const clips=bins.map(b=>videoVector(b,method.run_id,size))
  for(let fold=0;fold<5;fold++){
    const {train,test}=videoSplit(clips,fold)
    const score=fitLogistic(train)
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

module.exports={videoPlan,videoBins,videoSplit,videoResults}

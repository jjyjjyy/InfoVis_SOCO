const SavedChart=(()=>{
  const {h,pct,fmt,download}=StudyUI
  const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
  const {token}=Charts
  const outcomes={Correct:token('accent-fill'),Incorrect:'#f9d5bf','Not tested':token('grid')}
  const outcome=c=>c.split!=='test'?'Not tested':c.predicted===c.condition?'Correct':'Incorrect'
  function draw(a,measure){
    const names=new Map(a.conditions.map(c=>[c.id,c.name]))
    const forecast=a.type==='classification'
    const compact=new Map(a.conditions.map((c,i)=>[c.id,c.name==='Condition '+(i+1)?String(i+1):c.id]))
    const states=a.states||[]
    const colors=states.map((_,i)=>StudyUI.color(a.layer,i))
    const label=measure?.metric||'State share'
    const stateIndex=measure?states.indexOf(measure.state_id):-1
    const metric=c=>stateIndex>=0?c.shares?.[stateIndex]*100:c.values?.[measure?.effect_id]
    const scalar=!!measure&&a.clips.some(c=>Number.isFinite(metric(c)))
    const stacked=!scalar&&a.clips.some(c=>c.shares)
    const values=scalar?a.clips.map(metric).filter(Number.isFinite):[]
    const low=values.reduce((v,n)=>Math.min(v,n),0),high=scalar?values.reduce((v,n)=>Math.max(v,n),0)||Number(low===0):1
    const unit=stateIndex>=0?'%':measure?.unit||''
    const title=scalar?[measure.state_id,label,unit?'('+unit+')':''].filter(Boolean).join(' '):stacked?'State share (%)':forecast?'Predicted condition':'Source intervals'
    const tracks=new Map()
    for(const [index,c] of a.clips.entries()){
      const key=JSON.stringify([c.condition,c.recording_id,c.entity_id||''])
      if(!tracks.has(key))tracks.set(key,[])
      tracks.get(key).push({...c,index})
    }
    const groups=[...tracks.values()].map(rows=>rows.sort((a,b)=>a.start_s-b.start_s))
    const W=740,left=64,width=654,step=stacked||scalar?155:94
    const legend=stacked?states.map((s,i)=>[s,colors[i]]):[]
    if(forecast){
      const present=new Set(a.clips.map(outcome))
      for(const [name,color] of Object.entries(outcomes))if(present.has(name))legend.push([name,color])
    }
    const y0=40+Math.ceil(legend.length/4)*19,H=y0+groups.length*step+26
    const text=(x,y,v,anchor='start',size=12,color=token('muted'))=>
      `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" fill="${color}">${h(v)}</text>`
    let svg=text(8,17,title,'start',14,token('ink'))
    for(const [i,[name,color]] of legend.entries()){
      const x=10+i%4*182,y=33+Math.floor(i/4)*19
      svg+='<rect x="'+x+'" y="'+(y-9)+'" width="10" height="10" fill="'+color+'"/>'+text(x+15,y,name)
    }
    for(const [j,items] of groups.entries()){
      const first=items[0],a0=first.start_s,b0=items.reduce((m,b)=>Math.max(m,b.end_s),a0)
      const top=y0+j*step+12,base=top+step-77
      const scale=width/(b0-a0)
      const Y=v=>base-(v-low)/(high-low)*(base-top)
      const rowTitle=[names.get(first.condition),StudyUI.recordingName(first.recording_id),a.layer!=='group'&&StudyUI.subject(first.recording_id,a.layer,first.entity_id)].filter((v,i,l)=>v&&l.indexOf(v)===i).join(' / ')
      svg+=text(8,top-7,rowTitle.length>90?rowTitle.slice(0,87)+'...':rowTitle,'start',13,token('ink'))
      if(stacked||scalar)for(const v of [low,high]){
        const y=Y(v)
        svg+=text(left-7,y+4,scalar?fmt(v):pct(v),'end',11)+`<path d="M${left} ${y}h${width}" stroke="${token('rule')}"/>`
      }
      if(low<0)svg+=`<path d="M${left} ${Y(0)}h${width}" stroke="${token('axis')}"/>`
      if(forecast)svg+=text(left-5,base+16,'Predicted','end',11)
      for(const c of items){
        const x=left+(c.start_s-a0)*scale,w=Math.max(.5,(c.end_s-c.start_s)*scale-1)
        const tip=[names.get(c.condition),StudyUI.recordingName(c.recording_id),StudyUI.subject(c.recording_id,a.layer,c.entity_id),c.start_s+' - '+c.end_s+' s']
        let body='',y=base
        if(scalar&&Number.isFinite(metric(c))){
          const v=metric(c)
          tip.push(label+' '+fmt(v)+' '+unit)
          body+=`<rect x="${x}" y="${Math.min(Y(0),Y(v))}" width="${w}" height="${Math.max(1,Math.abs(Y(v)-Y(0)))}" fill="${colors[stateIndex]||token('accent')}"/>`
        }else if(stacked&&c.shares){
          for(const [i,v] of c.shares.entries()){
            const height=v*(base-top)
            y-=height
            if(v)body+=`<rect x="${x}" y="${y}" width="${w}" height="${height}" fill="${colors[i]}"/>`
            tip.push(states[i]+' '+pct(v))
          }
        }else if(!scalar)body+=`<rect x="${x}" y="${top}" width="${w}" height="${base-top}" fill="${token('accent-edge')}"/>`
        if(forecast){
          tip.push('Predicted '+names.get(c.predicted),c.split)
          if(c.probabilities)tip.push(...a.conditions.map(v=>v.name+' '+pct(c.probabilities[v.id])))
          body+=`<rect x="${x}" y="${base+4}" width="${w}" height="17" fill="${outcomes[outcome(c)]}"/>`
          const code=compact.get(c.predicted)
          if(code&&w>=Math.max(9,code.length*7))body+=text(x+w/2,base+17,code,'middle',11)
        }
        const hint=tip.filter(Boolean).join(' | ')
        svg+=`<g role="button" data-clip="${c.index}" tabindex="0" aria-label="${h(hint)}"><title>${h(hint)}</title>${body}<rect class="bin-frame" x="${x}" y="${top}" width="${w}" height="${base-top+(forecast?22:0)}" stroke-width="2" fill="transparent"/></g>`
      }
      for(let i=0;i<=5;i++){
        const t=a0+(b0-a0)*i/5
        svg+=text(left+i*width/5,base+(forecast?37:19),b0-a0<10?fmt(t)+' s':clock(t),i===0?'start':i===5?'end':'middle')
      }
    }
    svg+=text(W/2,H-8,'Time in recording (min:sec or s)','middle',13)
    return `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${h(title)}" xmlns="http://www.w3.org/2000/svg" font-family="Arial, sans-serif">${svg}</svg>`
  }
  function save(a,node,format){
    const svg=node.cloneNode(true)
    const width=svg.viewBox.baseVal.width,height=svg.viewBox.baseVal.height+44
    svg.setAttribute('viewBox',`0 -44 ${width} ${height}`)
    svg.setAttribute('width',width)
    svg.setAttribute('height',height)
    svg.insertAdjacentHTML('afterbegin',`<rect y="-44" width="${width}" height="${height}" fill="white"/><text x="8" y="-21" font-size="15" fill="${token('ink')}">${h(a.title)}</text>`)
    const type='image/svg+xml;charset=utf-8'
    const source=new XMLSerializer().serializeToString(svg)
    if(format==='svg')return download(a.analysis_id+'.svg',source,type)
    const image=new Image()
    image.onload=()=>{
      URL.revokeObjectURL(image.src)
      const canvas=document.createElement('canvas')
      canvas.width=width*2
      canvas.height=height*2
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
      canvas.toBlob(blob=>{if(blob)download(a.analysis_id+'.png',blob,'image/png')})
    }
    image.onerror=()=>URL.revokeObjectURL(image.src)
    image.src=URL.createObjectURL(new Blob([source],{type}))
  }
  return {draw,save,clock}
})()

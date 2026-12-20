const PairedResults=(()=>{
  function tracks(a,b,rows){
    const store=SocoSDK.store
    const {recordings,sets}=store.metadata
    const layer=a.layer,cache=new Map()
    for(const item of rows){
      const c=item.x
      const ep=recordings.findIndex(r=>r.recording_id===c.recording_id)
      const id=JSON.stringify([ep,c.entity_id])
      if(!cache.has(id)){
        const index=sets[layer].findIndex((_,i)=>store.entity(ep,layer,i)===c.entity_id)
        const samples=index<0?[]:store.query({layer,index,ep}).map(w=>({
          start:(w.start_us-recordings[ep].origin_us)/1e6,end:(w.end_us-recordings[ep].origin_us)/1e6,
          a:w.states[a.run_id],b:w.states[b.run_id]
        }))
        cache.set(id,samples.filter(w=>w.a!=null&&w.b!=null))
      }
      const data=cache.get(id)
      let lo=0,hi=data.length
      while(lo<hi){
        const mid=(lo+hi)>>1
        if(data[mid].end<=c.start_s)lo=mid+1
        else hi=mid
      }
      item.ep=ep
      item.track=[]
      for(let i=lo;i<data.length&&data[i].start<c.end_s;i++)item.track.push(data[i])
      const {score,values}=ResultMatch.grouping(item.track)
      item.partition=score
      item.values=values
      item.peak=values.reduce((best,v,i)=>best<0||v>values[best]?i:best,-1)
    }
  }

  function render(host,a,b,linked,signal){
    const {h,fmt,option,pct,csv}=StudyUI
    const {rows,left,right}=ResultMatch.match(a,b)
    const labels=new Map(a.conditions.map(c=>[c.id,c.name]))
    const names=[a,b].map(ResultMatch.model)
    if(names[0]===names[1])names.splice(0,2,a.run_id,b.run_id)
    const prediction=a.type==='classification'
    const stats=prediction?ResultMatch.prediction(rows,a.conditions):ResultMatch.conditionShift(rows,a.conditions)
    const effects=prediction?[]:ResultMatch.measures(a,b)
    const signed=v=>(v>0?'+':'')+fmt(v)
    const quality=v=>v==null?'N/A':pct(v)
    const totals=stats?[quality(stats.first),quality(stats.second)]:[a,b].map(r=>r.effects.length+' measures')
    const caption=prediction?'Balanced accuracy on '+rows.length+' matched test clips':
      stats?'State share shift across all clusters between '+a.conditions.map((c,i)=>c.name+' ('+stats.counts[i]+')').join(' and '):'Matched clips: '+rows.length
    const excluded=left===rows.length&&right===rows.length?'':' | Excluded: '+(left-rows.length)+' first, '+(right-rows.length)+' second'
    const outcome=['Both correct','First only','Second only','Both incorrect']
    const subjects=new Set(rows.map(r=>r.x.entity_id))
    const clipName=r=>{
      const c=r.x
      const entity=subjects.size>1&&a.layer!=='group'?' / '+StudyUI.subject(c.recording_id,a.layer,c.entity_id):''
      return (SocoSDK.store.metadata.recordings[r.ep]?.name||c.recording_id)+entity+' / '+c.start_s+' - '+c.end_s+' s'
    }
    const buttons=prediction?`<div class="paired-counts" aria-label="Correct predictions by model">
      <table><thead><tr><th>First / Second</th><th>Correct</th><th>Incorrect</th></tr></thead><tbody>
      ${[0,1].map(i=>'<tr><th>'+(i?'Incorrect':'Correct')+'</th>'+[0,1].map(j=>{
        const k=i*2+j,n=stats.cells[k]
        return '<td><button data-group="'+k+'" title="'+outcome[k]+'" '+(n?'':'disabled')+'>'+n+'</button></td>'
      }).join('')+'</tr>').join('')}</tbody></table>
      <div class="paired-actions">
        <button data-group="diff" ${stats.different?'':'disabled'}>Different predictions <b>${stats.different} / ${rows.length}</b></button>
        <button data-group="all">All matched clips <b>${rows.length}</b></button>
        <small>Rows: first model / Columns: second model</small>
      </div></div>`:
      `<label class="pair-measure">Rank clips by<select data-measure-pair><option value="-1">State grouping difference</option>
        ${effects.map(({x},i)=>option(i,x.metric+' ('+x.unit+')',-1)).join('')}</select></label>
        <div class="pair-estimate"></div>`
    tracks(a,b,rows)
    host.innerHTML=`<div class="paired-head">
      ${names.map((name,i)=>`<div><small>${i?'Second':'First'} / ${h(a.layer)}</small><strong title="${h(name)}">${h(name)}</strong><b>${totals[i]}</b></div>`).join('')}
      </div>
      <p class="paired-note">${h(caption+excluded)}
        ${stats&&stats.first!=null&&stats.second!=null?' | Second minus first: '+signed(100*(stats.second-stats.first))+' pp':''}</p>
      ${!prediction&&stats?'<p class="paired-note">Shift (%) = half the sum of absolute share changes across all states, with equal weight per matched clip.</p>':''}
      ${buttons}
      <div class="paired-key"></div>
      <div class="paired-nav"><button class="light" data-prev aria-label="Previous matched clip">Prev</button>
        <select data-case aria-label="Matched clip"></select>
        <button class="light" data-next aria-label="Next matched clip">Next</button>
        <button class="action" data-play-pair>Play clip</button></div>
      <div class="paired-cases" aria-label="Matched intervals"></div>
      <div class="paired-now"></div>
      <div class="paired-track"></div>
      <div class="paired-footer"><span data-position></span><button class="light" data-peak hidden>Go to peak</button><button class="light" data-pair-csv>Matched CSV</button></div>`
    const one=s=>host.querySelector(s)
    const select=one('[data-case]'),panel=one('.paired-track')
    const colors=Charts.palette(a.layer+(Demo.real?'-recorded':''))
    const stateName=code=>h(Demo.layers[a.layer].stateIds?.[code]??Demo.layers[a.layer].names[code])
    const metric=r=>prediction?outcome[r.cell]:r.diffValue==null?'N/A':r.measure?signed(r.diffValue)+' '+r.measure.x.unit:pct(r.diffValue)
    let group=prediction&&stats.different?'diff':'all',selected=[],current,activeIndex=-1,last
    let jumping=false
    const estimate=one('.pair-estimate')
    function rank(i){
      const measure=effects[i]
      for(const r of rows){
        r.measure=measure
        const v=r.x.values?.[measure?.x.effect_id],w=r.y.values?.[measure?.y.effect_id]
        r.diffValue=!measure?r.partition:Number.isFinite(v)&&Number.isFinite(w)?w-v:null
      }
      if(measure){
        const {x,y,delta}=measure
        estimate.textContent='Saved effects: '+fmt(x.estimate)+' vs '+fmt(y.estimate)+' '+x.unit+
          '. Change: '+signed(delta)+' '+x.unit+'. Clip ranking uses absolute differences in matched values. Saved effects use their original samples.'
      }else estimate.textContent='Ranked by grouping difference (%)'
    }
    function sync(){
      if(!current||signal.aborted)return
      const {ep,time}=state,c=current.x
      const inside=ep===current.ep&&time>=c.start_s&&time<c.end_s
      if(!inside&&!jumping&&!(ep===current.ep&&time===c.end_s&&!player.playing)){
        const i=selected.findIndex(r=>r.ep===ep&&time>=r.x.start_s&&time<r.x.end_s&&
          (r.x.recording_id!==c.recording_id||r.x.entity_id===c.entity_id))
        if(i>=0){visit(i,false);return}
      }
      const point=panel.querySelector('.paired-cursor')
      if(point){
        point.hidden=!inside
        const scrub=panel.querySelector('input')
        if(inside&&scrub&&document.activeElement!==scrub)scrub.value=time
        if(inside)point.style.left=100*(time-c.start_s)/(c.end_s-c.start_s)+'%'
      }
      const key=ep+'|'+time.toFixed(2)+'|'+player.playing
      if(key===last)return
      last=key
      const i=inside?current.track.findIndex(w=>w.start<=time&&time<w.end):-1
      const win=current.track[i],value=current.values[i]
      const label=win?stateName(win.a)+' / '+stateName(win.b)+(value==null?'':' | Difference '+pct(value)):'No shared state window'
      one('[data-position]').innerHTML=inside?time.toFixed(1)+' s | '+label+' | '+current.track.length+' shared windows':'Playhead outside this clip'
      one('[data-play-pair]').textContent=player.playing&&inside?'Pause':'Play clip'
    }
    function seekTime(t){
      if(state.ep!==current.ep||state.runs.length!==2)linked(a,current.x,false,b)
      state.ep=current.ep
      player.seek(state.ep,t)
    }
    function visit(i,seek=true){
      if(signal.aborted||!selected.length)return
      current=selected[i]
      activeIndex=i
      last=null
      select.value=String(i)
      for(const btn of host.querySelectorAll('[data-slot]'))btn.setAttribute('aria-pressed',String(+btn.dataset.slot===i))
      const c=current.x,steps=current.track
      const bar=(w,k,index)=>{
        const x=Math.max(0,(w.start-c.start_s)/(c.end_s-c.start_s)),end=Math.min(1,(w.end-c.start_s)/(c.end_s-c.start_s))
        const diff=k==='diff'
        const color=diff?'rgba(194,82,17,'+current.values[index]+')':colors[w[k]%colors.length]
        const value=diff?pct(current.values[index]):stateName(w[k])
        return '<i title="'+value+' | '+w.start+' - '+w.end+' s" style="left:'+100*x+'%;width:'+100*(end-x)+'%;background:'+color+'"></i>'
      }
      panel.innerHTML=steps.length?`<div class="paired-lanes">
        ${['a','b'].map((k,j)=>'<div class="paired-row"><span title="'+h(names[j])+'">'+h(names[j])+'</span><div>'+steps.map(w=>bar(w,k)).join('')+'</div></div>').join('')}
        ${current.values.length?'<div class="paired-row paired-diff"><span>Difference</span><div>'+steps.map((w,i)=>bar(w,'diff',i)).join('')+'</div></div>':''}
        <div class="paired-rail"><b class="paired-cursor"></b><input type="range" min="${c.start_s}" max="${Math.max(c.start_s,c.end_s-.001)}" step=".001" aria-label="Time within matched clip"></div></div>`:'No shared state windows for this interval.'
      const slider=panel.querySelector('input')
      if(slider)slider.oninput=()=>seekTime(Number(slider.value))
      const peak=one('[data-peak]')
      peak.hidden=!(current.partition>0)
      if(!peak.hidden){
        const t=Math.max(c.start_s,steps[current.peak].start)
        peak.title='Largest grouping difference: '+pct(current.values[current.peak])+' at '+fmt(t)+' s'
        peak.onclick=()=>seekTime(t)
      }
      const note=prediction?'Actual: '+h(labels.get(c.condition))+' | Predicted: '+h(labels.get(c.predicted))+' / '+h(labels.get(current.y.predicted)):
        h(metric(current))
      one('.paired-now').innerHTML='<strong>'+h(clipName(current))+'</strong> '+note+
        (prediction||current.measure?' | Grouping difference: '+quality(current.partition):'')
      if(seek){
        jumping=true
        try{
          if(!linked(a,c,false,b))one('.paired-now').textContent='No matching recording or subject.'
        }finally{jumping=false}
      }
      sync()
    }
    function show(code){
      group=code
      selected=rows.filter(r=>group==='all'||(group==='diff'?r.diff:r.cell===Number(group)))
      if(!prediction)selected.sort((l,r)=>(r.diffValue==null?-1:Math.abs(r.diffValue))-(l.diffValue==null?-1:Math.abs(l.diffValue)))
      for(const btn of host.querySelectorAll('[data-group]'))btn.setAttribute('aria-pressed',String(btn.dataset.group===group))
      select.innerHTML=selected.map((r,i)=>option(i,(i+1)+' / '+selected.length+'  '+clipName(r)+'  '+metric(r),0)).join('')
      const legend=one('.paired-key')
      if(prediction){
        const pos=new Map(selected.map((r,i)=>[r,i]))
        const groups=new Map()
        for(const r of rows){
          if(!groups.has(r.ep))groups.set(r.ep,[])
          groups.get(r.ep).push(r)
        }
        legend.innerHTML=outcome.map((label,i)=>'<span class="pair-tone-'+i+'">'+label+'</span>').join('')+
          '<small>One tile per test clip, in time order</small>'
        one('.paired-cases').innerHTML=[...groups].map(([ep,items])=>
          '<div class="paired-series"><span>'+h(SocoSDK.store.metadata.recordings[ep].name)+'</span><div>'+
          items.map(r=>'<button class="pair-tone-'+r.cell+'" '+(pos.has(r)?'data-slot="'+pos.get(r)+'"':'disabled')+
            ' title="'+h(clipName(r)+' | '+metric(r))+'" aria-label="'+h(clipName(r)+' | '+metric(r))+'"><i></i></button>').join('')+'</div></div>'
        ).join('')
      }else{
        const max=selected.reduce((m,r)=>Math.max(m,Math.abs(r.diffValue||0)),0)
        legend.textContent=(selected[0].measure?'Absolute clip difference':'State grouping difference')+' | Highest first | '+
          (selected.every(r=>r.diffValue==null)?'No paired measurements':(selected[0].measure?'Max '+fmt(max)+' '+selected[0].measure.x.unit:'Max '+pct(max)))
        one('.paired-cases').innerHTML='<div class="paired-ranked">'+selected.map((r,i)=>{
          const value=max?Math.abs(r.diffValue||0)/max:0
          return '<button data-slot="'+i+'" title="'+h(clipName(r)+' | '+metric(r))+'" aria-label="Clip '+(i+1)+'"><i style="height:'+100*value+'%"></i></button>'
        }).join('')+'</div>'
      }
      for(const b of host.querySelectorAll('[data-prev],[data-next]'))b.disabled=selected.length<2
      visit(0)
    }
    host.onclick=e=>{
      const btn=e.target.closest('button')
      if(!btn)return
      const d=btn.dataset
      if('group' in d)show(d.group)
      if('slot' in d)visit(+d.slot)
      if('prev' in d||'next' in d)visit((activeIndex+('prev' in d?-1:1)+selected.length)%selected.length)
      if('playPair' in d){
        const c=current.x
        const inside=state.ep===current.ep&&state.time>=c.start_s&&state.time<c.end_s-.05
        if(player.playing&&!inside)player.pause()
        if(player.playing&&inside)player.pause()
        else if(inside&&state.runs.length===2)player.toggle(c.end_s)
        else linked(a,c,true,b)
        sync()
      }
      if('pairCsv' in d){
        csv('matched-clips',['run_1','run_2','recording_id','entity_id','start_s','end_s','condition','prediction_1','prediction_2','shared_windows','grouping_difference','metric','second_minus_first'],
          selected.map(({x,y,track,partition,measure,diffValue})=>[a.run_id,b.run_id,x.recording_id,x.entity_id,x.start_s,x.end_s,x.condition,x.predicted,y.predicted,track.length,partition,measure?.x.metric,measure?diffValue:null]))
      }
    }
    select.onchange=()=>visit(+select.value)
    if(!prediction){
      rank(-1)
      one('[data-measure-pair]').onchange=e=>{rank(+e.target.value);show('all')}
    }
    queueMicrotask(()=>{if(!signal.aborted)show(group)})
    return sync
  }
  return {render}
})()

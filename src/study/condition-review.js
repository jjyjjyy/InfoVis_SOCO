const ConditionReview=(()=>{
  const {h,seconds}=StudyUI
  function mount(host,q,data,s,signal,linked,mark,feedback){
    let model,bins=[],active=-1,aligning=false
    const contains=(w,ep,time,entity)=>w.ep===ep&&(!entity||w.entity===entity)&&w.start<=time&&time<w.end
    function remember(i,time){
      const w=bins[i]
      if(!w)return
      s.interval={ep:w.ep,entity:w.entity,side:w.side,start:w.start,end:w.end,rec:w.rec,at:time}
      s.side=w.side
      s.entity=w.entity
    }
    function highlight(i){
      if(active===i)return
      host.querySelector('[data-bin="'+active+'"]')?.removeAttribute('aria-current')
      active=i
      host.querySelector('[data-bin="'+i+'"]')?.setAttribute('aria-current','true')
      for(const b of host.querySelectorAll('.exp-bar'))b.setAttribute('aria-pressed',String(+b.dataset.side===bins[i]?.side))
    }
    function sync(){
      if(aligning||!model||signal.aborted||!bins.length)return
      const t=Math.round(state.time*1e6)
      if(active>=0&&contains(bins[active],state.ep,t,s.entity)){
        s.interval.at=t
        return
      }
      const i=bins.findIndex(w=>contains(w,state.ep,t,s.entity))
      if(i>=0)remember(i,t)
      highlight(i)
    }
    function seek(i,t){
      const w=bins[i]
      if(!w||signal.aborted)return
      const time=t>=w.start&&t<w.end?t:w.start
      aligning=true
      let ok
      try{
        ok=linked({layer:q.layer,run_id:model.id,title:q.title},
          {recording_id:w.rec,entity_id:w.entity,start_s:seconds(w.start),end_s:seconds(w.end)},false,undefined,seconds(time))
      }finally{aligning=false}
      if(!ok){feedback.textContent='No matching recording or subject.';return}
      remember(i,time)
      highlight(i)
      for(const b of host.querySelectorAll('[data-bin]'))b.setAttribute('aria-pressed',String(+b.dataset.bin===i))
    }
    function locate(row){
      if(!row)return
      const i=bins.findIndex(w=>w.side===row.side&&contains(w,row.ep,row.start,row.entity))
      if(i>=0)seek(i,row.start)
    }
    function selectSide(i){
      if(bins[active]?.side===i)return
      const rows=model.groups[i]?.rows
      if(rows?.length)locate(rows.find(w=>w.hit)||rows[0])
    }
    function showModel(next,side){
      model=next
      const saved=s.interval
      bins=model.groups.flatMap(g=>BehaviorQuestions.bins(g))
      active=-1
      host.innerHTML=`<div class="q-bar"><h3>Recording statistics</h3><small>${h(model.name)} / ${h(q.behavior)} / ${h(model.mapping.states.join(' + '))}</small></div>
        <small>All shared observations, pooled by condition</small>
        ${QuestionCharts.summary(data,model)}
        <div class="q-intervals"><div class="q-bar"><strong>Time in behavior per minute</strong><small>0-100%</small></div>
          <div class="q-timeline">${QuestionCharts.timeline(bins,data.conditions)}</div></div>`
      for(const el of host.querySelectorAll('.exp-bar'))mark(el,model,+el.dataset.side)
      host.onclick=e=>{
        const b=e.target.closest('[data-bin]')
        if(b)seek(+b.dataset.bin)
        const bar=e.target.closest('.exp-bar')
        if(bar)selectSide(+bar.dataset.side)
      }
      const now=saved?.at??saved?.start
      const i=saved?bins.findIndex(w=>w.rec===saved.rec&&w.entity===saved.entity&&w.start<=now&&now<w.end):-1
      const restore=i>=0&&(side==null||bins[i].side===side)
      function restoreTime(){
        if(signal.aborted||!host.isConnected||next!==model)return
        if(restore)seek(i,now)
        else if(model.groups[side]?.rows.length)selectSide(side)
        else if(bins.length)seek(0)
        Memos.refresh()
      }
      if(saved&&host.isConnected)restoreTime()
      else queueMicrotask(restoreTime)
    }
    return {showModel,sync,locate,selectSide}
  }
  return {mount}
})()

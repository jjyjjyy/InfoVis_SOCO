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
    const choices=[['A','Condition 1'],['B','Condition 2'],['Exclude','Exclude']]
    const node=dialog('Edit conditions',`<div class="st-line">
       <label>Condition 1<input id="label-a" maxlength="60" value="${h(current?.names.A||'Condition 1')}"></label>
       <label>Condition 2<input id="label-b" maxlength="60" value="${h(current?.names.B||'Condition 2')}"></label>
       ${file('labels','Import labels') }${button('export','Export labels')}</div>
       <div class="st-line st-preset">${button('byrec','By recording')}<label>Seconds<input type="number" min="0" step="any" id="phase-s" value="${seconds(Math.min(120e6,Math.floor(shortest/2)))}"></label>
       ${button('phase','First / last')}${button('split','Split clips')}${picker('selection-side','Assign to',choices,'A')}${button('selected','Use selection ('+selection.length+')')}</div>
       <p>Times from recording start | Group ID = experimental unit</p>
       <div class="st-scroll"><table class="label-plan"><thead><tr><th><input type="checkbox" id="st-check-all" aria-label="All intervals"></th><th>Recording</th><th>Start (s)</th><th>End (s)</th><th>Label</th><th>Group ID</th><th></th></tr></thead><tbody id="label-list"></tbody></table></div>
       <div class="st-line">${button('add','Add interval')}${button('bulk','Label checked')}${button('undo','Undo')}${button('clear','Clear rows')}<span id="label-count"></span></div>
       <div class="st-line st-end">${current?button('reset','Reset conditions'):''}${button('apply','Apply conditions','action')}</div>`)
    const list=id('label-list')
    const errors=e=>alert(node,e)
    const names=()=>({A:id('label-a').value.trim()||'Condition 1',B:id('label-b').value.trim()||'Condition 2'})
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
          return plan.names[s]+' '+seconds(Contrast.sum(group.map(r=>r.b-r.a)))+' s / '+new Set(group.map(r=>r.rec)).size+' recordings'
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
        <td><select data-field="condition" aria-label="Label">${choices.map(([v,label])=>option(v,label,r.condition)).join('')}</select></td>
        <td>${input('group_id',r.group_id)}</td><td><button type="button" data-do="drop" class="light" aria-label="Remove interval ${i+1}">Remove</button></td></tr>`).join('')
      id('st-check-all').checked=false
      node.querySelector('[data-do=undo]').disabled=!undo.length
      node.querySelector('[data-do=selected]').disabled=!selection.length
      count()
    }
    for(const field of [id('label-a'),id('label-b')])field.oninput=count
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

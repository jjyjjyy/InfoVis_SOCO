const StudyUI=(()=>{
  const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const fmt=n=>Number.isFinite(n)?String(+n.toFixed(3)):'-'
  const pct=n=>Number.isFinite(n)?(n*100).toFixed(1)+'%':'-'
  const seconds=t=>+(t/1e6).toFixed(6)
  const option=(value,title,current)=>`<option value="${h(value)}"${value===current?' selected':''}>${h(title)}</option>`
  const picker=(id,label,values,current)=>`<label>${h(label)}<select id="${id}">${values.map(v=>Array.isArray(v)?option(v[0],v[1],current):option(v,v,current)).join('')}</select></label>`
  const button=(action,title,cls='light')=>`<button type="button" data-do="${action}" class="${cls}">${h(title)}</button>`
  const input=(field,value,type='text')=>`<input aria-label="${h(field)}" data-field="${field}" type="${type}" value="${h(value)}" ${type==='number'?'min="0" step="any"':''}>`
  const card=(name,body,extra='')=>`<section class="study-card"><div class="st-line"><h2>${h(name)}</h2>${extra}</div>${body}</section>`
  const unit=(data,f)=>f+(data.units.get(f)?' ('+data.units.get(f)+')':'')
  function recordingName(id){
    if(Demo.common||!id)return id
    return SocoSDK.store.metadata.recordings.find(r=>r.recording_id===id)?.name||id
  }
  function subject(rec,layer,id){
    if(!id)return ''
    const prefix=rec+'/'+layer+'/'
    if(!id.startsWith(prefix))return id
    const name=id.slice(prefix.length)
    if(Demo.common){
      if(layer==='group'&&Demo.layers.group?.entities.length===1&&/^\d+(?:-\d+)+$/.test(name))return 'Group of '+name.split('-').length
      return layer==='pair'&&/^\d+-\d+$/.test(name)?name.replace('-', ' + '):name
    }
    const members=SocoSDK.store.metadata.sets[layer]?.find(group=>group.join('-')===name)
    if(!members)return name
    if(layer==='group'&&members.length===Demo.mice.length)return 'Group of '+members.length
    return members.map(subjectName).join(' + ')
  }
  const palettes=new Map()
  const color=(layer,i)=>{
    if(!Demo.layers[layer])return 'hsl('+((i*137.508)%360)+' 51% 43%)'
    if(!palettes.has(layer))palettes.set(layer,Demo.layers[layer]?Charts.palette(layer+'-recorded'):Charts.palette('animals'))
    return palettes.get(layer)[i]||'hsl('+((i*137.508)%360)+' 51% 43%)'
  }
  document.addEventListener('dataset-opened',()=>palettes.clear())
  const swatch=c=>`<i class="st-dot" style="background:${c}"></i>`
  const id=name=>document.getElementById(name)
  function dialog(title,body){
    const node=id('study-dialog')
    node.innerHTML=`<div class="section-head"><h2 id="study-heading">${h(title)}</h2>${button('close','Close')}</div><div class="st-inner">${body}</div><div role="alert" class="st-warning"></div>`
    node.querySelector('[data-do=close]').onclick=()=>node.close()
    if(!node.open)node.showModal()
    node.scrollTop=0
    return node
  }
  const alert=(node,e)=>{node.querySelector('[role=alert]').textContent=e?.message||String(e||'')}
  function download(name,body,type){
    const link=document.createElement('a')
    link.download=name
    link.href=URL.createObjectURL(new Blob([body],{type}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),3000)
  }
  const csv=(name,fields,rows)=>download(name+'.csv',[fields,...rows].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv;charset=utf-8')
  const read=file=>{
    if(!file||file.size>64*1024*1024)throw Error('Choose a file up to 64 MB.')
    return file.text()
  }
  const file=(action,label,accept='.csv')=>`<label class="light st-file">${h(label)}<input type="file" data-file="${action}" accept="${accept}"></label>`
  function actions(node,handlers){
    node.onclick=event=>{
      const b=event.target.closest('[data-do]')
      if(b&&handlers[b.dataset.do])handlers[b.dataset.do](b,event)
    }
  }
  return {h,fmt,pct,seconds,recordingName,subject,option,picker,button,input,unit,color,swatch,card,id,dialog,alert,csv,download,file,read,actions}
})()

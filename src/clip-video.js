const ClipVideo=(()=>{
  const clips=Demo.recordings
  const linked=new Map()
  const select=document.getElementById('display')
  const picker=document.getElementById('clip-files')
  const button=document.getElementById('link-clips')
  const box=document.getElementById('pose')
  const note=document.getElementById('clip-message')
  let available=false,preferred=select.value
  function source(ep){
    display(false)
    note.hidden=true
    if(Demo.common){
      StudyReview.enter(ep)
      const entry=Demo.media.get(ep)
      if(entry?.video)return entry.video
      if(entry?.example==null)return null
      ep=entry.example
    }
    if(linked.has(ep))return linked.get(ep)
    const name=clips[ep].name+'.webm'
    return location.protocol==='file:'||localPreview?'local-clips/'+name:null
  }
  function display(active){
    available=active
    const pose=!Demo.common||StudyReview.has(state.ep)
    for(const opt of select.options)opt.disabled=opt.value!=='video'&&!pose
    select.value=pose?preferred:'video'
    box.dataset.display=available?select.value:'pose'
    const entry=Demo.common&&Demo.media.get(state.ep)
    button.textContent=entry?.video?'Replace video':'Link video'
    document.getElementById('link-pose').textContent=entry?.poseFile||entry?.track?'Replace pose':'Link pose CSV'
    document.getElementById('path').disabled=!pose
    document.getElementById('path').parentElement.hidden=box.dataset.display==='video'
    document.getElementById('clip-name').hidden=available
    select.parentElement.hidden=!available
    button.hidden=available&&!Demo.common
  }
  const movie=document.getElementById('movie')
  const mini=document.getElementById('mini-replay')
  function mirror(stage,width){
    const canvas=stage.firstElementChild
    const mode=box.classList.contains('video-failed')?'pose':box.dataset.display
    const video=mode!=='pose'&&movie.readyState>=2&&movie.videoWidth>0
    const height=video?Math.round(width*movie.videoHeight/movie.videoWidth):Math.round(width*.75)
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width
      canvas.height=height
    }
    const ctx=canvas.getContext('2d')
    ctx.clearRect(0,0,width,height)
    if(video)ctx.drawImage(movie,0,0,width,height)
    const skeleton=document.getElementById('skeleton').firstElementChild
    stage.lastElementChild.replaceChildren()
    if(mode!=='video'&&skeleton)stage.lastElementChild.append(skeleton.cloneNode(true))
  }
  let visible=false
  function preview(){
    if(visible)mirror(mini,320)
  }
  new ResizeObserver(([entry])=>{
    visible=entry.contentRect.width>0
    preview()
  }).observe(mini)
  for(const event of ['loadeddata','seeked','emptied','error'])movie.addEventListener(event,preview)
  function bind(reload){
    select.onchange=()=>{preferred=select.value;display(available);show(state.time,true)}
    button.onclick=()=>picker.click()
    picker.onchange=async()=>{
      const files=[...picker.files]
      picker.value=''
      if(!files.length)return
      if(Demo.common){
        const entry=Demo.media.get(state.ep)||{}
        entry.video=files[0]
        delete entry.videoIssue
        Demo.media.set(state.ep,entry)
        ProjectState.changed(false)
        StudyReview.status()
        reload()
        return
      }
      button.disabled=true
      try{
        const chosen=new Map()
        for(const file of files){
          if(file.size>35000000)throw Error()
          const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
          const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
          const ep=clips.findIndex(c=>c.hash===hash)
          if(ep<0)throw Error()
          chosen.set(ep,file)
        }
        for(const [ep,file] of chosen)linked.set(ep,file)
        if(chosen.has(state.ep))reload()
        else{
          note.textContent='Linked the other clip. Choose it on the timeline to play its video.'
          note.hidden=false
        }
      }catch{
        note.textContent='Select the original clip-a.webm or clip-b.webm that matches this demo.'
        note.hidden=false
      }finally{button.disabled=false}
    }
  }
  function setMode(value){
    preferred=['overlay','video','pose'].includes(value)?value:'overlay'
    display(available)
  }
  function reset(){
    preferred='overlay'
    picker.accept=Demo.common?'video/*':'.webm'
    picker.multiple=!Demo.common
    button.title=Demo.common?'Attach a local video starting at this recording start.':'Choose clip-a.webm or clip-b.webm'
    document.getElementById('link-pose').hidden=!Demo.common
    display(false)
  }
  const bounds=ep=>available&&select.value!=='pose'?clips[ep].bbox:null
  function skeletonOnly(ep){
    if(Demo.common)return
    note.textContent='Skeleton replay. Use Link video to add '+clips[ep].name+'.webm from this device.'
    note.hidden=false
  }
  function refresh(){display(available)}
  function videoStatus(reason){if(Demo.common)StudyReview.videoStatus(reason)}
  return {reset,setMode,get mode(){return preferred},source,display,bind,bounds,refresh,videoStatus,skeletonOnly,mirror,preview}
})()

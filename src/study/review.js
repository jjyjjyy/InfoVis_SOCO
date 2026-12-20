const StudyReview=(()=>{
  const D=BehaviorData
  const {h,id}=StudyUI
  const panel=id('study-media'),note=id('clip-message')
  let job
  const recent=new Set()
  const has=ep=>Demo.media.get(ep)?.example!=null||!!Demo.media.get(ep)?.track
  function status(){
    panel.hidden=!Demo.folder
    if(panel.hidden){
      panel.querySelector('div').replaceChildren()
      return
    }
    let videos=0,poses=0
    const rows=Demo.recordings.map(rec=>{
      const m=Demo.media.get(rec.ep)
      if(m.video&&!m.videoIssue)videos++
      if(m.poseFile&&!m.poseIssue)poses++
      const video=m.videoIssue||m.video?.name||'No video'
      const pose=m.poseIssue||m.poseFile?.name||'No skeleton'
      return `<tr><th>${h(rec.recording_id)}</th><td>${h(video)}</td><td>${h(pose)}</td></tr>`
    })
    const n=rows.length
    panel.querySelector('summary').textContent=`Files | Video ${videos}/${n} | Skeleton ${poses}/${n}`
    panel.querySelector('div').innerHTML=`<table><thead><tr><th>Recording</th><th>Video</th><th>Skeleton</th></tr></thead><tbody>${rows.join('')}</tbody></table>`
  }
  function message(text){
    note.textContent=text
    note.hidden=!text
  }
  function stop(){
    job?.abort()
    job=null
  }
  function cancel(){
    stop()
    recent.clear()
    panel.open=false
    message('')
  }
  function remember(entry){
    if(!entry.poseFile)return
    recent.delete(entry)
    recent.add(entry)
    if(recent.size>2){
      const oldest=recent.values().next().value
      delete oldest.track
      recent.delete(oldest)
    }
  }
  function install(ep,track,file){
    const entry=Demo.media.get(ep)||{}
    entry.track=track
    entry.poseFile=file
    delete entry.poseIssue
    Demo.media.set(ep,entry)
    remember(entry)
    if(ep===state.ep){
      message('')
      ClipVideo.refresh()
      show(state.time,true)
    }
    status()
    return track
  }
  function attach(text,ep=state.ep){
    const rec=Demo.recordings[ep]
    const track=PoseTable.parse(text,rec.recording_id,rec.duration_us)
    if(ep===state.ep)stop()
    return install(ep,track)
  }
  async function load(ep,file){
    stop()
    const rec=Demo.recordings[ep],data=Demo
    const {signal}=job=new AbortController()
    const current=()=>!signal.aborted&&data===Demo&&ep===state.ep
    const progress=p=>{if(current())message('Reading skeleton: '+p+'%')}
    progress(0)
    try{
      const track=await PoseTable.read(file,rec.recording_id,rec.duration_us,progress,signal)
      if(current()){
        if(Demo.media.get(ep)?.poseFile!==file)ProjectState.changed(false)
        install(ep,track,file)
      }
    }catch(err){
      if(!current())return
      const entry=Demo.media.get(ep)
      if(entry?.poseFile===file){
        entry.poseIssue=err.message
        status()
      }
      message('Skeleton: '+err.message)
    }
  }
  function enter(ep){
    stop()
    const entry=Demo.media.get(ep)
    if(entry?.track)remember(entry)
    else if(entry?.poseFile&&!entry.poseIssue)load(ep,entry.poseFile)
    if(entry?.poseIssue||entry?.videoIssue)message([entry.videoIssue,entry.poseIssue].filter(Boolean).join(' | '))
  }
  function videoStatus(reason){
    const entry=Demo.common&&Demo.media.get(state.ep)
    if(entry?.video&&entry.videoIssue!==reason){
      entry.videoIssue=reason
      status()
    }
  }
  document.addEventListener('dataset-opened',status)
  panel.addEventListener('toggle',()=>{if(panel.open)status()})
  id('link-pose').onclick=()=>id('pose-file').click()
  id('pose-file').onchange=e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(file)load(state.ep,file)
  }
  return {pose:PoseTable.parse,has,attach,enter,cancel,status,videoStatus,scene:StudyScene.draw}
})()

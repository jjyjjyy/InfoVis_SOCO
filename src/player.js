function createPlayer(movie,show,onPlaying,clips=null) {
  let recording=-1, request, asset, timeout, loaded=false
  let stopTime=null, playing=false, timer, anchor, time=0, speed=1, fallback=false
  const error=document.getElementById('play-error')
  const container=document.getElementById('pose')
  const retry=document.getElementById('retry-video')
  const status=document.getElementById('video-status')
  const setPlaying=value=>{
    playing=value
    onPlaying(value)
  }
  const length=()=>Demo.common?Demo.recordings[recording]?.duration||Demo.duration:Demo.duration
  function pause() {
    cancelAnimationFrame(timer)
    stopTime=null
    const resync=playing&&loaded&&!fallback&&!movie.seeking
    movie.pause()
    setPlaying(false)
    if(resync){
      time=movie.currentTime
      show(time)
    }
  }
  function message(text){
    status.textContent=text
    status.hidden=!text
  }
  function fail(reason){
    if(fallback)return
    clearTimeout(timeout)
    loaded=false
    fallback=true
    request.abort()
    movie.pause()
    message('')
    container.classList.add('video-failed')
    clips?.display(false)
    if(reason){
      clips?.videoStatus(reason)
      error.textContent=`${reason} The timeline is still available.`
      error.hidden=retry.hidden=false
    }else clips?.skeletonOnly(recording)
    show(time,true)
    if(playing)start()
  }
  async function load(ep){
    clearTimeout(timeout)
    request?.abort()
    request=new AbortController()
    const {signal}=request
    loaded=fallback=false
    error.hidden=retry.hidden=true
    container.classList.remove('video-failed')
    message('Loading video...')
    movie.onerror=movie.onloadedmetadata=movie.onloadeddata=movie.onended=null
    movie.removeAttribute('src')
    movie.load()
    if(asset)URL.revokeObjectURL(asset)
    asset=null
    const src=clips.source(ep)
    if(!src)return fail('')
    timeout=setTimeout(()=>fail('Video loading timed out.'),15000)
    try{
      if(src instanceof File)asset=URL.createObjectURL(src)
      else if(location.protocol!=='file:'){
        const response=await fetch(src,{headers:{Range:'bytes=0-0'},signal})
        if(clips&&response.status===404)return fail('')
        if(!response.ok)throw Error(`Video request failed (HTTP ${response.status}).`)
        if(response.status===206)await response.body?.cancel()
        else{
          const blob=await response.blob()
          if(signal.aborted)return
          asset=URL.createObjectURL(blob)
        }
      }
      if(signal.aborted)return
      movie.onerror=()=>{
        if(signal.aborted||!movie.error)return
        if(clips&&typeof src==='string'&&location.protocol==='file:'&&movie.error.code===4)return fail('')
        fail(clips?'Cannot play this clip.':`Cannot open ${src.split('/').at(-1)}.`)
      }
      movie.onloadedmetadata=()=>{
        if(signal.aborted||fallback||movie.readyState<1)return
        if(clips&&(Demo.common?movie.duration+0.25<length():Math.abs(movie.duration-length())>1/Tracks.fps))return fail('Clip duration does not match.')
        loaded=true
        movie.currentTime=time
        movie.playbackRate=speed
        if(playing)start()
      }
      movie.onloadeddata=()=>{
        if(signal.aborted)return
        clearTimeout(timeout)
        message('')
        if(clips){
          clips.videoStatus()
          clips.display(true)
          show(time,true)
        }
      }
      movie.onended=()=>{
        if(!playing||signal.aborted||!movie.ended)return
        if(stopTime!=null)return finishClip()
        time=length()
        show(time)
        pause()
      }
      movie.src=asset||src
      movie.load()
    }catch(e){
      if(!signal.aborted)fail(e.message||'Video unavailable.')
    }
  }
  function seek(ep,seconds){
    pause()
    time=Math.max(0,Math.min(Demo.common?Demo.recordings[ep].duration:Demo.duration,seconds))
    if(ep!==recording){
      recording=ep
      load(ep)
    }
    if(loaded)movie.currentTime=time
    show(time)
  }
  function finishClip(){
    const end=stopTime-1/Tracks.fps
    setPlaying(false)
    seek(recording,end)
  }
  function tick(now){
    if(!playing)return
    if(fallback){
      time=Math.min(length(),time+(now-anchor)*speed/1000)
      anchor=now
    }else time=Math.min(length(),movie.currentTime)
    if(stopTime!=null&&time>=stopTime)return finishClip()
    show(time)
    if(time>=length()||(!fallback&&movie.ended))pause()
    else timer=requestAnimationFrame(tick)
  }
  function start(){
    const {signal}=request
    anchor=performance.now()
    if(!fallback)movie.play().catch(e=>{
      if(signal.aborted||!playing||!movie.paused)return
      if(e.name==='NotAllowedError'||e.name==='AbortError'){
        pause()
        message('Press Play to resume video')
      }else fail('Video playback failed.')
    })
    cancelAnimationFrame(timer)
    timer=requestAnimationFrame(tick)
  }
  function toggle(limit=null){
    if(playing)return pause()
    if(time>=length()-1/Tracks.fps)seek(recording,0)
    stopTime=Number.isFinite(limit)?limit:null
    setPlaying(true)
    if(loaded)message('')
    if(loaded||fallback)start()
  }
  function rate(value){
    speed=value
    movie.playbackRate=speed
  }
  retry.onclick=()=>{pause();load(recording)}
  clips?.bind(retry.onclick)
  function reload(ep,t){recording=-1;seek(ep,t)}
  return {seek,pause,toggle,reload,rate,get playing(){return playing}}
}

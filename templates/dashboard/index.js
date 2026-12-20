function summary(panel,{result,h,fmt,replay}){
  const visible=result.rows.slice(0,20)
  const bars=visible.map(row=>{
    const delta=(row.after-row.before)*100
    const x=50+Math.min(0,delta/2)
    const bar='<rect x="'+x+'%" width="'+Math.abs(delta/2)+'%" height="12" y="4" fill="'+(delta<0?'#bd693d':'#247969')+'"/>'
    const plot='<svg width="100%" height="20" aria-hidden="true">'+bar+'<rect x="50%" width="1" height="20" fill="currentColor"/></svg>'
    const label=h(row.event)+' '+(delta>0?'+':'')+fmt(delta)+' pp'
    return '<div class="clip-line"><span>'+label+'</span>'+plot+
      (row.clip_id?'<button class="light" data-play="'+h(row.clip_id)+'">Play</button>':'')+'</div>'
  })
  panel.innerHTML='<strong>Time moving after minus before the cue</strong>'+
    '<p class="result-note">Percentage points, from -100 to +100. The center line marks zero.</p>'+bars.join('')+
    (visible.length<result.rows.length?'<p class="result-note">First 20 events. The table includes all events.</p>':'')
  panel.onclick=e=>{
    const target=e.target.closest('[data-play]')
    if(target)replay(target.dataset.play,true)
  }
}
export default {
  resultType:'event_response',
  render(host,{present}){present({summary})}
}

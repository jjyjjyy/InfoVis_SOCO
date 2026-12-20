const StudyScene=(()=>{
  const {h,id,color}=StudyUI
  function trails(track,i,height){
    const start=track.times[i]-3000000
    return track.centers.map((joint,member)=>{
      let path='',last
      for(let j=i;j>=0&&track.times[j]>=start;j--){
        const tick=track.times[j],frame=track.frames.get(tick)
        const x=frame[2*joint],y=frame[2*joint+1]
        if(x==null)continue
        path+=(last-tick<=250000?'L':'M')+x*720+' '+y*height
        last=tick
      }
      return path?`<path d="${path}" stroke="${color('individual',member)}" fill="none" stroke-width="2" opacity=".5"/>`:''
    }).join('')
  }
  function skeleton(track,t,trail){
    let lo=0,hi=track.times.length
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(track.times[mid]<=t)lo=mid+1
      else hi=mid
    }
    const i=lo-1
    if(i<0||t-track.times[i]>250000)return '<span class="loading-pose">No pose at this time</span>'
    const movie=id('movie')
    const height=movie.videoWidth?720*movie.videoHeight/movie.videoWidth:540
    const frame=track.frames.get(track.times[i])
    const points=track.joints.map(({member,name,link},k)=>{
      if(frame[2*k]==null)return ''
      const x=frame[2*k]*720,y=frame[2*k+1]*height,c=color('individual',member)
      const edge=link!=null&&frame[2*link]!=null?
        `<line x1="${x}" y1="${y}" x2="${frame[2*link]*720}" y2="${frame[2*link+1]*height}" stroke="${c}" stroke-width="3"/>`:''
      return edge+`<circle cx="${x}" cy="${y}" r="4" stroke="white" fill="${c}"><title>${h(track.members[member])} | ${h(name)}</title></circle>`
    }).join('')
    return `<svg viewBox="0 0 720 ${height}" preserveAspectRatio="xMidYMid meet">${trail?trails(track,i,height):''}${points}</svg>`
  }
  function draw(ctx,t){
    const entry=Demo.media.get(ctx.ep)
    if(entry?.track)return skeleton(entry.track,BehaviorData.us(ctx.time),ctx.trail)
    if(entry?.example!=null){
      const slot=entry.slot(ctx.layer,StudySource.index(ctx,ctx.layer))
      return Recording.scene({...ctx,ep:entry.example,layer:slot<0?'group':ctx.layer,mouse:slot,pairIndex:slot},t)
    }
    if(entry?.poseFile&&!entry.poseIssue)return '<span class="loading-pose">Reading skeleton...</span>'
    return '<span class="loading-pose">Link video or pose CSV to review this recording.</span>'
  }
  return {draw}
})()

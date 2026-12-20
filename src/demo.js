const Demo = Tracks.real ? Tracks : (() => {
  const {step,count,episodes,fps,frames,rank,mice,distance,wrap} = Tracks
  const pairs = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]]
  const methods = [
    ['Pose mixture','Window features'],
    ['Pose + HSMM','Duration smoothing'],
    ['Ordered sequence','Late motion weighted']
  ]
  const layers = {
    individual:{title:'Individual', names:['Rest','Turn','Walk','Run'], axes:['Speed (BL/s)','Turn rate (deg/s)'], x:[0,2.5],y:[0,180],moving:[2,3]},
    pair:{title:'Pair', names:['Still','Travel','Approach','Separate'], axes:['Pair distance (BL)','Closing speed (BL/s)'], x:[0,11],y:[-3.6,3.6],moving:[1,2,3]},
    group:{title:'Group', names:['Rest','Disperse','Gather','Travel'],axes:['Group spread (BL)','Mean speed (BL/s)'],x:[0,5.5],y:[0,2.5],moving:[1,2,3]}
  }
  const mean = list => list.reduce((a,b)=>a+b,0)/list.length
  const spread = row => {
    const center = {x:mean(row.map(p=>p.x)),y:mean(row.map(p=>p.y))}
    return mean(row.map(p => distance(p,center)))
  }

  function pooled(members) {
    return {distance_traveled:mean(members.map(p=>p.metrics.distance_traveled)),
      max_speed:Math.max(...members.map(p=>p.metrics.max_speed)),
      jitter:mean(members.map(p=>p.metrics.jitter))}
  }

  function features(window) {
    const seconds = (window.length-1)/fps
    const individuals = mice.map(m => {
      const positions = window.map(row => row[m])
      let length = 0, turns = 0, residual = 0
      const speeds=[]
      positions.slice(1).forEach((p,i) => {
        const step=distance(positions[i],p)
        length += step
        speeds.push(step*fps)
        if(i>0){
          const prev=positions[i-1]
          residual+=distance(positions[i],{x:(prev.x+p.x)/2,y:(prev.y+p.y)/2})**2
        }
        turns += Math.abs(wrap(p.a-positions[i].a))
      })
      const x = length/seconds, y = turns*180/Math.PI/seconds
      const code = x<.45 ? y<30 ? 0 : 1 : x<1.4 ? 2 : 3
      const metrics={distance_traveled:length,max_speed:Math.max(...speeds),
        jitter:100*Math.sqrt(residual/(positions.length-2)),displacement:distance(positions[0],positions.at(-1)),
        speed_sd:Math.sqrt(mean(speeds.map(s=>(s-x)**2)))}
      return {x,y,code,metrics}
    })
    const dyads = pairs.map(([a,b]) => {
      const d = window.map(row => distance(row[a],row[b]))
      const x = mean(d), y = (d[0]-d.at(-1))/seconds
      const code = Math.max(individuals[a].x,individuals[b].x)<.45 ? 0 : Math.abs(y)<.26 ? 1 : y>0 ? 2 : 3
      const members=[individuals[a],individuals[b]]
      const metrics={...pooled(members),mean_speed:mean(members.map(p=>p.x)),
        distance_sd:Math.sqrt(mean(d.map(v=>(v-x)**2))),faster_speed:Math.max(...members.map(p=>p.x)),
        slower_speed:Math.min(...members.map(p=>p.x))}
      return {x,y,code,metrics}
    })
    const radii = window.map(spread)
    const change = (radii.at(-1)-radii[0])/seconds
    const y = mean(individuals.map(p=>p.x))
    const code = y<.38 ? 0 : Math.abs(change)<.14 ? 3 : change>0 ? 1 : 2
    const metrics={...pooled(individuals),speed_sd:Math.sqrt(mean(individuals.map(p=>(p.x-y)**2))),
      spread_change:radii.at(-1)-radii[0],closest_distance:Math.min(...dyads.map(p=>p.x)),
      farthest_distance:Math.max(...dyads.map(p=>p.x))}
    return [...individuals,...dyads,{x:mean(radii),y,code,metrics}]
  }

  function recording(ep) {
    const length = fps * step
    const measurements = Array.from({length:count},(_,i) => {
      const segment = frames[ep].slice(i*length,(i+1)*length+1)
      const late = features(segment.slice(length/2))
      return features(segment).map(({x,y,code,metrics},j) => ({x,y,metrics,states:[code,code,late[j].code]}))
    })
    return measurements.map((row,i) => {
      for (const [j,item] of row.entries()) {
        const last = measurements[i-1]?.[j].states[0], next = measurements[i+1]?.[j].states[0]
        if (last != null && last === next) item.states[1] = last
      }
      return {id:ep*count+i,ep,i,mice:row.slice(0,4),pairs:row.slice(4,10),group:row[10]}
    })
  }
  const data = Array.from({length:episodes},(_,ep) => recording(ep)).flat()
  return {duration:Tracks.duration,step,count,episodes,rank,mice,pairs,methods,layers,data}
})()

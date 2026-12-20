const Tracks = typeof Recording !== 'undefined' && Recording || (() => {
  const fps = 12, duration = 60, step = 3, episodes = 8
  const count = duration / step
  const mice = [0,1,2,3]
  const rank = (ep,m) => 1 + (ep + m) % 4
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y)
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a))
  const frame = t => Math.min(fps*duration-1,Math.max(0,Math.floor(t*fps+1e-6)))

  function generate(ep) {
    let seed = 703 + ep * 1009
    const rand = () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0)/4294967296)
    const animals = mice.map(m => ({
      x: (m%2 ? 7.1 : 1.4) + rand(), y: (m<2 ? 1 : 4.7) + rand(),
      a: rand()*Math.PI*2, gait:0, speed:0, rate:0, turn:0
    }))
    return Array.from({length:duration*fps+1},(_,f) => {
      const t = f/fps
      for (const [m,p] of animals.entries()) {
        if (f % (step*fps) === 0) {
          const vigor = .74 - .38*t/duration + (rank(ep,m)===1 ? .18 : -.08) + .12*Math.sin(ep*5)
          const moving = rand()<vigor
          p.goal = moving ? .55 + rand()*1.65 : rand()*.08
          p.turn = (rand()-.5) * (moving ? 1.38 : rand()<.55 ? .36 : 4.8)
        }
        if (!f) continue
        const prev = p.a
        p.speed += (p.goal - p.speed)*.25
        p.rate += (p.turn - p.rate)*.28
        let a = prev + (p.rate + Math.sin(t*6+m)*.15)/fps
        let vx = Math.cos(a), vy=Math.sin(a)
        if (p.x + vx*p.speed/fps < .7 || p.x + vx*p.speed/fps > 9.3) vx = -vx
        if (p.y + vy*p.speed/fps < .7 || p.y + vy*p.speed/fps > 6.3) vy = -vy
        p.a = Math.atan2(vy,vx)
        p.x += vx*p.speed/fps
        p.y += vy*p.speed/fps
        p.gait += p.speed*11/fps
      }
      for (let k=0; k<3; k++) {
        for (const [i,p] of animals.entries()) {
          for (const q of animals.slice(i+1)) {
            const d = distance(p,q)
            if (d>=.83) continue
            const n = (.83-d)/Math.max(d,.0001)*.5
            const dx = (q.x-p.x)*n, dy = (q.y-p.y)*n
            p.x -= dx
            q.x += dx
            p.y -= dy
            q.y += dy
          }
          p.x=Math.max(.7,Math.min(9.3,p.x))
          p.y=Math.max(.7,Math.min(6.3,p.y))
        }
      }
      return animals.map(({x,y,a,gait}) => ({x,y,a,gait}))
    })
  }

  function joints({x,y,a,gait}) {
    const pt = (u,v) => [x+Math.cos(a)*u-Math.sin(a)*v,y+Math.sin(a)*u+Math.cos(a)*v]
    const leg = .09*Math.sin(gait), bend = .05*Math.cos(gait*.45)
    return [
      pt(.5,bend),pt(.24,0),pt(.05,0),pt(-.22,0),pt(-.48,0),
      pt(.26,-.13),pt(.26,.13),pt(.12+leg,-.18),pt(.12-leg,.18),
      pt(-.22-leg,-.19),pt(-.22+leg,.19),
      pt(-.72,bend),pt(-1,.1*Math.sin(gait*.27)),pt(-1.22,.17*Math.sin(gait*.27+.7))
    ]
  }
  const frames = Array.from({length:episodes},(_,ep) => generate(ep))
  return {fps,duration,step,episodes,count,mice,rank,distance,wrap,frame,joints,frames}
})()

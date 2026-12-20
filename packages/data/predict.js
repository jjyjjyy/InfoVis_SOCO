function fitLogistic(train) {
  const counts = [0, 0]
  for (const row of train) counts[row.side]++
  if (Math.min(...counts) < 2) return null

  const weights = new Float64Array(train[0].x.length)
  const gradient = new Float64Array(weights.length)
  let intercept = 0

  function score(x) {
    let z = intercept
    for (let i = 0; i < x.length; i++) z += x[i] * weights[i]
    return 1 / (1 + Math.exp(-z))
  }

  for (let epoch = 0; epoch < 120; epoch++) {
    gradient.fill(0)
    let offset = 0
    for (const { x, side } of train) {
      const residual = (score(x) - side) * 0.5 / counts[side]
      offset += residual
      for (let i = 0; i < x.length; i++) gradient[i] += residual * x[i]
    }
    intercept -= offset
    for (let i = 0; i < weights.length; i++) {
      weights[i] -= gradient[i] + 0.01 * weights[i]
    }
  }
  return score
}

function predictClips(rows,target){
  const valid=rows.filter(r=>r.complete)
  const bySide=(list,side)=>list.filter(r=>r.side===side)
  const covered=list=>list.some(r=>r.side===0)&&list.some(r=>r.side===1)
  const unscored=reason=>({reason,predictions:[],accuracy:null})
  if(!covered(valid))return unscored('Both labels need complete clips. Shorten the clip duration or check the time coverage.')
  const folds=[]
  if(target==='source'){
    const unique=side=>new Set(bySide(rows,side).map(r=>r.rec))
    const a=unique(0),b=unique(1)
    if(a.size!==1||b.size!==1||[...a][0]===[...b][0])
      return unscored('Video source needs two different recordings, one per label.')
    for(let fold=0;fold<5;fold++){
      const test=valid.filter(r=>r.fold===fold)
      const blocked=new Set()
      for(const t of test)for(const j of [-1,0,1])blocked.add(JSON.stringify([t.rec,t.index+j]))
      const train=valid.filter(r=>r.fold!==fold&&!blocked.has(JSON.stringify([r.rec,r.index])))
      folds.push({train,test})
    }
  }else{
    if(valid.some(r=>!r.group))return unscored('Specify independent group IDs in the condition editor for condition prediction.')
    const groups=new Map()
    for(const row of valid){
      if(!groups.has(row.group))groups.set(row.group,new Set())
      groups.get(row.group).add(row.side)
    }
    const ids=[...groups.keys()].sort()
    const groupSets=[0,1].map(s=>ids.filter(g=>groups.get(g).has(s)))
    if(groupSets.some(set=>set.length<2))return unscored('Each label needs at least two independent groups. One video per label supports a source comparison only.')
    const shared=ids.filter(g=>groups.get(g).size===2)
    const singles=groupSets.map(set=>set.filter(g=>!shared.includes(g)))
    const n=Math.min(5,shared.length+Math.min(...singles.map(s=>s.length)))
    const foldOf=new Map()
    shared.forEach((g,i)=>foldOf.set(g,i%n))
    for(const side of singles)side.forEach((g,i)=>foldOf.set(g,(shared.length+i)%n))
    for(let i=0;i<n;i++)folds.push({test:valid.filter(r=>foldOf.get(r.group)===i),train:valid.filter(r=>foldOf.get(r.group)!==i)})
  }
  const predictions=[]
  folds.forEach(({train,test},j)=>{
    if (!covered(test)) return
    const score = fitLogistic(train)
    if (!score) return
    for(const row of test){
      const p=score(row.x)
      predictions.push({id:row.id,side:row.side,p,fold:j+1,guess:Number(p>.5)})
    }
  })
  if(!covered(predictions))return unscored('No valid split. Each training fold needs at least two clips per label and each test fold needs both labels.')
  const rates=[0,1].map(side=>{
    const test=bySide(predictions,side)
    return test.filter(r=>r.guess===side).length/test.length
  })
  return {predictions,rates,accuracy:(rates[0]+rates[1])/2}
}
if (typeof module !== 'undefined') module.exports = Object.assign(predictClips, {fitLogistic})

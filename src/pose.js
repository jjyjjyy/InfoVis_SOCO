const Pose = (() => {
  const round = value => value.toFixed(2)

  const scene=(...args)=>Demo.scene(...args)

  function measurements(row, layer, key) {
    if(row.missing||row.gap)return ''
    const keys=key?[key,key==='x'?'y':'x']:['x','y']
    return keys.map(k => {
      const [name,unit] = Summary.measures[layer][k].split(' (')
      return `<div><span>${name}</span><strong>${!Number.isFinite(row[k])?'-':key?row[k].toFixed(3):round(row[k])}</strong> <small>${unit.slice(0,-1)}</small></div>`
    }).join('')
  }
  return {scene, measurements}
})()

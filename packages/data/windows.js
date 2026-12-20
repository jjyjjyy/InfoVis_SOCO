const ObservationWindows = (() => {
  function sample(row, layer, index) {
    if (layer === 'individual') return row.mice[index]
    if (layer === 'pair') return row.pairs[index]
    return row.groups ? row.groups[index] : row.group
  }

  function compile(source, settings, windows = source.data) {
    const { layer, runs, mouse, pairIndex, groupIndex } = settings
    const index = layer === 'individual' ? mouse : layer === 'pair' ? pairIndex : groupIndex
    let previous

    return windows.map(window => {
      const { id, ep, i } = window
      const raw = sample(window, layer, index ?? 0)
      const labels = runs.map(run => raw?.states[run])
      const parts = raw?.samples && runs.map(run => raw.samples[run])
      const point = parts ? parts[0] : raw
      const row = {
        ...point?.metrics,
        id, ep, i,
        a: window.a ?? i * source.step,
        b: window.b ?? (i + 1) * source.step,
        x: point?.x,
        y: point?.y,
        features: point?.features,
        tsne: raw?.tsne,
        extent: point?.extent,
        parts, labels,
        missing: labels.some(label => label == null),
        differs: labels.length === 2 && labels[0] !== labels[1]
      }
      if (row.missing) return row
      if (previous?.ep === ep && previous.b === row.a) previous.nextId = id
      previous = row
      return row
    })
  }

  function side(row, column) {
    const point = column && row.parts?.[column]
    return point ? { ...row, ...point, ...point.metrics } : row
  }

  function available(ctx) {
    if (ctx.recording == null && !ctx.all.some(row => row.missing)) return ctx.all
    return ctx.all.filter(row => !row.missing && (ctx.recording == null || row.ep === ctx.recording))
  }

  return { sample, compile, side, available }
})()

if (typeof module !== 'undefined') module.exports = ObservationWindows

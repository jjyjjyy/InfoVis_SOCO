function render(host, ctx) {
  if (!ctx.controls) return
  const { controls, plan, ui, replacePlan, selectedRows } = ctx
  const editor = createLabelEditor(ctx)
  const { h, actions, button } = ui
  const title = plan ? h(plan.names.A + ' vs ' + plan.names.B) : 'Custom conditions'
  const summary = plan
    ? plan.segments.length + ' intervals'
    : ''
  controls.hidden = false
  controls.innerHTML = `<div class="st-line">
    <div><b>${title}</b>${summary?`<p>${summary}</p>`:''}</div>
    ${plan ? button('export', 'Export labels') : ''}
    <button class="action" id="edit-labels">${plan ? 'Edit labels' : 'Define conditions'}</button>
  </div>`
  actions(controls, {export: () => editor.exportFile(plan)})
  controls.querySelector('#edit-labels').onclick = () => {
    editor.open(ctx.data, plan, selectedRows(), replacePlan)
  }
  if (plan) {
    createDashboard(ctx).dashboard(host, ctx)
  } else {
    host.innerHTML = '<section class="study-card"><h2>Quick analysis</h2><p>No conditions defined</p></section>'
  }
}

export default { render, renderQuick: render }

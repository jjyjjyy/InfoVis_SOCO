({
  dashboards(modules, count) {
    const available = item => item.result_type ? count(item.result_type) : 0
    return modules.slice().sort((a, b) => available(b) - available(a))
  }
})

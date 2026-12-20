export default {
  render(host){
    const note=document.createElement('p')
    note.className='mod-caption'
    note.textContent='Signal analysis is not available yet.'
    host.replaceChildren(note)
  }
}

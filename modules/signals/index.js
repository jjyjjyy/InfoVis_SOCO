export default {
  render(host){
    const note=document.createElement('p')
    note.className='mod-caption'
    note.textContent='To be developed'
    host.replaceChildren(note)
  }
}

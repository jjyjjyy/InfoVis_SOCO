const ProjectMemos=(()=>{
  const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
  const validId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)
  function checked(threads){
    if(!Array.isArray(threads)||!threads.every(t=>validId(t?.id)&&typeof t.view?.dataset==='string'&&t.anchor&&
        Array.isArray(t.comments)&&t.comments.length&&t.comments.every(c=>typeof c?.text==='string'))||
        new Set(threads.map(t=>t.id)).size!==threads.length)throw Error('Invalid project memo threads.')
    return threads
  }
  return {id,validId,checked}
})()
if(typeof module!=='undefined')module.exports=ProjectMemos

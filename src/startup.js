const localPreview=location.protocol==='http:'&&['localhost','127.0.0.1'].includes(location.hostname)&&/^\/(index\.html)?$/.test(location.pathname)

;(()=>{
  const missing=[]
  function record(e){
    if(e.target instanceof HTMLScriptElement&&e.target.src){
      const path=e.target.getAttribute('src')
      if(path!=='data/clips/analyses.js')missing.push(path)
    }
  }
  document.addEventListener('error',record,true)
  document.addEventListener('DOMContentLoaded',()=>{
    document.removeEventListener('error',record,true)
    if(window.BehaviorWorkbench&&!missing.length)return
    const notice=document.createElement('div')
    notice.role='alert'
    const issue=missing.length?'Could not load '+missing.slice(0,3).join(', ')+'.':'The workspace could not start.'
    const fix=location.protocol==='file:'?'Extract the complete site folder and open index.html inside it.':
      'Check that all site files are published under the same path.'
    notice.textContent=issue+' '+fix+' '
    const reload=document.createElement('button')
    reload.className='action'
    reload.textContent='Reload'
    reload.onclick=()=>location.reload()
    notice.append(reload)
    document.body.classList.remove('choose-data')
    document.body.replaceChildren(notice)
  },{once:true})
})()

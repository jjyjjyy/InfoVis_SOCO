const SocoViews=(()=>{
  const clips=window.SocoDataset?.profile==='clips'
  const all=SocoBuiltins.map(m=>clips&&m.clips?{...m,...m.clips}:m)
  const views=all.filter(m=>m.type==='view')
  const keys=views.map(m=>m.key),titles=views.map(m=>m.title)
  const get=id=>all.find(m=>m.key===id)
  const nav=document.querySelector('nav[aria-label="Analysis views"]')
  nav.replaceChildren(...views.map(m=>{
    const a=document.createElement('a')
    a.href='#'+m.key
    a.textContent=m.tab
    return a
  }))
  return {get,all,keys,titles,clips}
})()

const SocoPackages=(()=>{
  const valid=id=>typeof id==='string'&&/^soco\.[a-z][a-z0-9-]{0,48}$/.test(id)
  const check=(m,db)=>{
    if(!valid(m.id)||m.sdk!=='^1.0.0'||!/^\d+\.\d+\.\d+$/.test(m.version))return 'Incompatible SDK'
    const absent=m.requires.data.filter(d=>!db.metadata.capabilities.includes(d))
    if(absent.length)return 'Requires '+absent.join(', ')
    if(!m.requires.layers.some(l=>db.metadata.features[l]))return 'No compatible observation layer'
    return ''
  }
  const later=(a,b)=>{
    const left=a.split('.').map(Number),right=b.split('.').map(Number)
    const i=left.findIndex((n,k)=>n!==right[k])
    return i>=0&&left[i]>right[i]
  }
  const release=(m,row)=>[m,...(m.history||[])].find(e=>e.id===row?.id&&e.version===row.version&&e.sha256===row.sha256&&e.url===row.url)
  const bytes=s=>new TextEncoder().encode(s)
  async function verify(m,source){
    const hash=await crypto.subtle.digest('SHA-256',bytes(source))
    if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')!==m.sha256)throw Error('Package verification failed. The existing installation is unchanged.')
  }
  let local
  function offline(){
    if(!local)local=new Promise((ok,fail)=>{
      const script=document.createElement('script')
      let packages
      window.SocoOffline=data=>{packages=data}
      script.src='registry/offline.js'
      script.onload=script.onerror=()=>{
        delete window.SocoOffline
        script.remove()
        if(packages)return ok(packages)
        local=null
        fail(Error('Cannot read registry/offline.js. Open the complete site folder.'))
      }
      document.head.append(script)
    })
    return local
  }
  const cacheName='soco-packages-v1-'+location.pathname.replace(/index\.html$/,'')
  const dbName=cacheName+'installs'
  const openDB=()=>new Promise((ok,fail)=>{
    const req=indexedDB.open(dbName,1)
    req.onupgradeneeded=()=>req.result.createObjectStore('modules',{keyPath:'id'})
    req.onsuccess=()=>ok(req.result)
    req.onerror=()=>fail(req.error)
  })
  function storage(){
    let db
    const temporary=new Map()
    const open=async()=>{
      if(location.protocol==='file:')return
      try{db=await openDB()}catch{}
    }
    async function transaction(id,row){
      if(!db){
        const k=dbName+'.'+id
        if(row===undefined&&temporary.has(id))return temporary.get(id)
        try{
          if(row===undefined)return JSON.parse(localStorage.getItem(k)||'null')
          if(row===null)localStorage.removeItem(k)
          else localStorage.setItem(k,JSON.stringify(row))
          temporary.delete(id)
        }catch{
          if(row===undefined)return null
          temporary.set(id,row)
        }
        return
      }
      return new Promise((ok,fail)=>{
        const t=db.transaction('modules',row===undefined?'readonly':'readwrite')
        const s=t.objectStore('modules')
        const q=row===undefined?s.get(id):row?s.put(row):s.delete(id)
        t.oncomplete=()=>ok(q.result)
        t.onabort=()=>fail(t.error||Error('Storage unavailable'))
      })
    }
    async function read(m){
      if(!SocoCatalog.some(c=>release(c,m)))throw Error('Install the current release')
      let source
      try{source=(await offline())[m.sha256]}catch(err){
        if(location.protocol==='file:')throw err
      }
      if(!source&&location.protocol!=='file:'){
        const response=await fetch(m.url,{cache:'no-store',redirect:'error',mode:'same-origin'})
        if(!response.ok)throw Error('Cannot load package | HTTP '+response.status)
        source=await response.text()
      }
      if(!source)throw Error('Package missing from registry/offline.js.')
      await verify(m,source)
      return source
    }
    async function prepare(m,source){
      await verify(m,source)
      const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
      try{
        const mod=(await import(url)).default
        if(!mod||typeof mod.render!=='function')throw Error('Missing render function')
        await mod.validate?.()
        return mod
      }finally{URL.revokeObjectURL(url)}
    }
    async function install(m,supplied){
      if(!SocoCatalog.some(c=>release(c,m)))throw Error('Package unavailable')
      const source=supplied??await read(m)
      const api=await prepare(m,source)
      const rec={id:m.id,version:m.version,enabled:true,sha256:m.sha256,url:m.url}
      await transaction(m.id,rec)
      return {rec,api}
    }
    const remove=m=>transaction(m.id,null)
    return {open,install,remove,read,prepare,transaction}
  }
  return {storage,check,valid,later,verify,release}
})()

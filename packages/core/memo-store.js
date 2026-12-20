const MemoStore=(()=>{
  const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)
  const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
  const message=text=>typeof text==='string'&&text.trim().length>0&&text.length<=4000
  const date=t=>Number.isSafeInteger(t)&&t>0&&t<=8640000000000000
  function create(dataset,storage,checkView,keyAt,validState=()=>false,project=null,onEdit=()=>{}){
    const managed=!!project?.projectId
    const prefix=managed?'behaviall.memos.'+project.projectId+'.'+dataset:'soco.memos.1.'+dataset+'.'
    const parked=[]
    let recovery=null
    const rows=new Map()
    let warning=''
    function validAnchor(view,a){
      if(a.version==null)return checkView(view)&&a.timeKey===keyAt(view)&&
        ['point','mark','selection','time','panel','text'].includes(a.kind)
      if(a.version!==2||'timeKey' in a||'time' in view||'ep' in view||'reviewId' in view||
         a.point!=null||['review','timeline','layers'].includes(a.panel)||!checkView({...view,ep:0,time:0}))return false
      if(a.kind==='analysis_result')return view.view==='analysis'&&typeof a.analysis_id==='string'&&!!a.analysis_id&&typeof a.target==='string'&&a.target.length<=8192
      if(a.kind==='state')return a.panel==='main'&&view.runs.includes(a.run)&&validState(view,a.code)
      if(a.kind==='mark')return a.panel==='main'&&view.runs.includes(a.run)&&!!a.pick
      if(a.kind==='selection')return a.panel==='main'&&!!view.selection?.length
      return ['chart','panel','text'].includes(a.kind)
    }
    function valid(thread){
      try{
        const {id,view,anchor,comments,resolved,created,updated}=thread
        return validId(id)&&view.dataset===dataset&&validAnchor(view,anchor)&&typeof resolved==='boolean'&&
          date(created)&&date(updated)&&updated>=created&&
          typeof anchor.panel==='string'&&/^(main|review|report|layers|timeline|p\d{1,4})$/.test(anchor.panel)&&
          typeof anchor.label==='string'&&anchor.label.length<=400&&
          (anchor.run==null||view.runs.includes(anchor.run))&&
          (anchor.pick==null||typeof anchor.pick==='string'&&/^[a-z0-9-]{1,60}$/.test(anchor.pick))&&
          (anchor.point==null||Number.isSafeInteger(anchor.point)&&view.selection?.includes(anchor.point))&&
          (anchor.quote==null||typeof anchor.quote==='string'&&anchor.quote.length<=350)&&
          Array.isArray(comments)&&comments.length>0&&new Set(comments.map(c=>c.id)).size===comments.length&&
          comments.every(c=>validId(c.id)&&date(c.at)&&message(c.text)&&(!c.edited||date(c.edited)))
      }catch{return false}
    }
    function load(){
      if(managed){
        rows.clear()
        parked.length=0
        for(const row of project.threads){
          if(row.view?.dataset===dataset&&valid(row))rows.set(row.id,row)
          else parked.push(row)
        }
        if(parked.length)warning=parked.length+' saved memo(s) could not be placed on these charts. They are kept in the project.'
        try{
          const raw=storage?.getItem(prefix)
          const cached=raw&&JSON.parse(raw)
          recovery=cached&&raw!==dump()&&accepts(cached)?cached:null
        }catch{warning='Browser backup unavailable. Save this project before closing.'}
        return
      }
      const next=new Map()
      warning=''
      try{
        for(let i=0;i<storage.length;i++){
          const key=storage.key(i)
          if(!key?.startsWith(prefix))continue
          try{
            const row=JSON.parse(storage.getItem(key))
            if(!valid(row)||prefix+row.id!==key)throw Error()
            next.set(row.id,row)
          }catch{warning='Some saved memos could not be matched to this dataset.'}
        }
        rows.clear()
        for(const [k,v] of next)rows.set(k,v)
      }catch{warning='Storage is blocked. Export memos before leaving this page.'}
    }
    function backup(){
      onEdit()
      recovery=null
      try{storage.setItem(prefix,dump())}
      catch{warning='Browser backup unavailable. Save the project or export memos before leaving.'}
    }
    function saved(){
      if(!managed)return
      recovery=null
      try{if(storage.getItem(prefix)===dump())storage.removeItem(prefix)}catch{}
    }
    function recover(){
      if(!recovery)return
      rows.clear()
      for(const row of recovery.threads)rows.set(row.id,row)
      onEdit()
      recovery=null
    }
    function save(row){
      if(!valid(row))throw Error('This memo or its saved view is invalid.')
      rows.set(row.id,row)
      if(managed)backup()
      else try{storage.setItem(prefix+row.id,JSON.stringify(row))}
      catch{warning='Not saved to this browser. Export memos before leaving this page.'}
      return row.id
    }
    function add(view,anchor,text){
      const now=Date.now()
      return save({id:id(),view,anchor,created:now,updated:now,resolved:false,comments:[{id:id(),at:now,text:text.trim()}]})
    }
    function change(key,op,body='',commentId){
      const row=rows.get(key)
      if(!row)throw Error('This memo is no longer available.')
      if(op==='delete'){
        if(!managed)try{storage.removeItem(prefix+key)}catch{throw Error('Could not remove the saved memo. Check browser storage.')}
        rows.delete(key)
        if(managed)backup()
        return null
      }
      const updated=Math.max(Date.now(),row.updated+1)
      const next={...row,updated}
      if(op==='reply')next.comments=[...row.comments,{id:id(),at:updated,text:body.trim()}]
      else if(op==='resolve')next.resolved=!row.resolved
      else if(op==='edit'||op==='remove'){
        const index=row.comments.findIndex(c=>c.id===commentId)
        if(index<0||index===0&&op==='remove')throw Error('Select a reply to remove.')
        next.comments=row.comments.slice()
        if(op==='remove')next.comments.splice(index,1)
        else next.comments[index]={...next.comments[index],text:body.trim(),edited:updated}
      }else throw Error('Unknown memo action.')
      return save(next)
    }
    const list=()=>[...rows.values()].sort((a,b)=>b.updated-a.updated)
    function dump(){return JSON.stringify({format:'soco.memos',version:2,dataset,threads:list()})}
    function accepts(data){
      return data?.format==='soco.memos'&&[1,2].includes(data.version)&&data.dataset===dataset&&Array.isArray(data.threads)&&
        data.threads.every(valid)&&new Set(data.threads.map(t=>t.id)).size===data.threads.length
    }
    function merge(data){
      if(!accepts(data))throw Error('Choose a behaviall memo file for this dataset. No changes were made.')
      let added=0
      for(const row of data.threads){
        if(rows.has(row.id)||parked.some(r=>r.id===row.id))continue
        if(managed)rows.set(row.id,row)
        else save(row)
        added++
      }
      if(managed&&added)backup()
      return added
    }
    load()
    return {prefix,managed,load,add,change,list,dump,merge,get:key=>rows.get(key),get warning(){return warning},
      snapshot:()=>[...parked,...list()],get canRecover(){return !!recovery},recover,saved}
  }
  return {create}
})()
if(typeof module!=='undefined')module.exports=MemoStore

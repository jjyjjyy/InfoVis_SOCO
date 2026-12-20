const PoseTable=(()=>{
  const D=typeof module==='undefined'?BehaviorData:require('./observations')
  const fields=['recording_id','clip_s','member_id','keypoint','x','y']
  function builder(recording,end){
    const frames=new Map(),members=[],joints=[],indices=new Map()
    let n=1
    function add(r){
      n++
      const tick=D.us(D.number(r.clip_s,'clip_s')),x=D.number(r.x,'x'),y=D.number(r.y,'y')
      if(r.recording_id!==recording)throw Error('Row '+n+' belongs to '+r.recording_id+'. Expected '+recording+'.')
      if(tick<0||tick>=end||!r.member_id||!r.keypoint||Math.min(x,y)<0||Math.max(x,y)>1)
        throw Error('Row '+n+' | Check time, member, keypoint and coordinates (0 to 1).')
      let points=indices.get(r.member_id)
      if(!points){
        points=new Map()
        indices.set(r.member_id,points)
        members.push(r.member_id)
      }
      if(!points.has(r.keypoint)){
        points.set(r.keypoint,joints.length)
        joints.push({member:members.indexOf(r.member_id),name:r.keypoint,parent:r.parent||''})
      }
      const i=points.get(r.keypoint)
      if(joints[i].parent!==(r.parent||''))throw Error('Inconsistent parent at row '+n+'.')
      if(!frames.has(tick))frames.set(tick,[])
      const frame=frames.get(tick)
      if(frame[2*i]!=null)throw Error('Repeated keypoint at row '+n+'.')
      frame[2*i]=x
      frame[2*i+1]=y
    }
    function finish(){
      if(!frames.size)throw Error('No skeleton samples in pose file.')
      const centers=members.map(()=>null)
      joints.forEach((joint,i)=>{
        joint.link=indices.get(members[joint.member]).get(joint.parent)
        if(joint.parent&&joint.link==null)throw Error('Unknown parent keypoint: '+joint.parent)
        if(centers[joint.member]==null||!joint.parent)centers[joint.member]=i
      })
      return {frames,times:[...frames.keys()].sort((a,b)=>a-b),members,joints,centers}
    }
    return {add,finish}
  }
  function parse(text,recording,end){
    const store=builder(recording,end)
    for(const row of D.table(text,fields))store.add(row)
    return store.finish()
  }
  async function read(file,recording,end,progress=()=>{},signal){
    const store=builder(recording,end)
    const decoder=new TextDecoder('utf-8',{fatal:true})
    const size=512*1024
    let tail='',header=''
    for(let offset=0;offset<file.size;offset+=size){
      const stop=Math.min(file.size,offset+size)
      const chunk=await file.slice(offset,stop).arrayBuffer()
      if(signal?.aborted)return null
      const text=tail+decoder.decode(chunk,{stream:stop<file.size})
      const cut=stop===file.size?text.length:Math.max(text.lastIndexOf('\n'),text.lastIndexOf('\r'))+1
      tail=text.slice(cut)
      if(tail.length>size)throw Error('Check the line breaks in the pose CSV.')
      let body=text.slice(0,cut)
      if(!header){
        const line=body.search(/[\r\n]/)
        if(line<0)continue
        header=body.slice(0,line)+'\n'
        body=body.slice(line+1)
      }
      if(body.trim())for(const r of D.table(header+body,fields))store.add(r)
      progress(Math.floor(100*stop/file.size))
    }
    return store.finish()
  }
  return {parse,read}
})()
if(typeof module!=='undefined')module.exports=PoseTable

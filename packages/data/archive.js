const ProjectZip=(()=>{
  const table=Uint32Array.from({length:256},(_,i)=>{
    for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1
    return i
  })
  async function crc(file){
    let value=0xffffffff
    const block=1024*1024
    for(let i=0;i<file.size;i+=block){
      const bytes=new Uint8Array(await file.slice(i,i+block).arrayBuffer())
      for(const b of bytes)value=table[(value^b)&255]^(value>>>8)
    }
    return ~value
  }
  function pack(...fields){
    const bytes=new Uint8Array(fields.reduce((n,x)=>n+(Array.isArray(x)?4:2),0))
    const view=new DataView(bytes.buffer)
    let at=0
    for(const field of fields){
      if(Array.isArray(field)){view.setUint32(at,field[0],true);at+=4}
      else{view.setUint16(at,field,true);at+=2}
    }
    return bytes
  }
  async function create(files,progress=()=>{}){
    const encoder=new TextEncoder()
    const chunks=[],directory=[]
    let offset=0,central=0
    if(files.size>=65535)throw Error('Too many files for ZIP. Save to a folder.')
    for(const [path,file] of files){
      const name=encoder.encode(path)
      if(offset+file.size+central+name.length*2+98>=0xffffffff)
        throw Error('Project exceeds 4 GiB. Use Save to folder.')
      progress(path)
      const entry=[20,2048,0,0,33,[await crc(file)],[file.size],[file.size],name.length,0]
      const local=pack([0x04034b50],...entry)
      const record=pack([0x02014b50],20,...entry,0,0,0,[0],[offset])
      chunks.push(local,name,file)
      directory.push(record,name)
      offset+=local.length+name.length+file.size
      central+=record.length+name.length
    }
    const end=pack([0x06054b50],0,0,files.size,files.size,[central],[offset],0)
    return new Blob([...chunks,...directory,end],{type:'application/zip'})
  }
  return {create}
})()
if(typeof module!=='undefined')module.exports=ProjectZip

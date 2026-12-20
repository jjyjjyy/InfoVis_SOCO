function packageZip(meta,js){
  const enc=new TextEncoder()
  const pack=(...sizes)=>{
    const bytes=new Uint8Array(sizes.reduce((n,[len])=>n+len,0))
    const view=new DataView(bytes.buffer)
    let p=0
    for(const [n,v]of sizes){view[n===4?'setUint32':'setUint16'](p,v,true);p+=n}
    return bytes
  }
  const local=[],central=[]
  let offset=0
  const files={'module.json':JSON.stringify(meta,null,2),'index.js':js}
  for(const [key,value] of Object.entries(files)){
    const name=enc.encode(key),data=enc.encode(value)
    let crc=-1
    for(const b of data){
      crc^=b
      for(let i=0;i<8;i++)crc=crc&1?0xedb88320^(crc>>>1):crc>>>1
    }
    const sizes=[[2,20],[2,0],[2,0],[2,0],[2,33],[4,~crc],[4,data.length],[4,data.length],[2,name.length],[2,0]]
    const head=pack([4,0x04034b50],...sizes)
    local.push(head,name,data)
    central.push(pack([4,0x02014b50],[2,20],...sizes,[2,0],[2,0],[2,0],[4,0],[4,offset]),name)
    offset+=head.length+name.length+data.length
  }
  const length=central.reduce((n,item)=>n+item.length,0)
  return new Blob([...local,...central,pack([4,0x06054b50],[2,0],[2,0],[2,2],[2,2],[4,length],[4,offset],[2,0])],{type:'application/zip'})
}

async function readPackage(file,catalog){
  const invalid=()=>{throw Error('Choose an unmodified module ZIP from this release of behaviall.')}
  if(!file||file.size>32*1024*1024||file.size<100)return invalid()
  const bytes=new Uint8Array(await file.arrayBuffer())
  const reader=new DataView(bytes.buffer)
  const text=new TextDecoder('utf-8',{fatal:true})
  let at=0
  function entry(name){
    if(at+30>bytes.length||reader.getUint32(at,true)!==0x04034b50||reader.getUint16(at+8,true)!==0)return invalid()
    const size=reader.getUint32(at+18,true)
    const length=reader.getUint16(at+26,true)
    if(length!==name.length||text.decode(bytes.subarray(at+30,at+30+length))!==name)return invalid()
    at+=30+length
    if(size>bytes.length-at||name==='module.json'&&size>256*1024)return invalid()
    const value=text.decode(bytes.subarray(at,at+size))
    at+=size
    return value
  }
  const description=entry('module.json')
  const m=catalog.find(item=>JSON.stringify(item,null,2)===description)
  if(!m)return invalid()
  const source=entry('index.js')
  await SocoPackages.verify(m,source)
  const original=new Uint8Array(await packageZip(m,source).arrayBuffer())
  if(bytes.length!==original.length||!bytes.every((x,i)=>x===original[i]))return invalid()
  return {id:m.id,source}
}

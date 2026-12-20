import {AsyncDuckDB,VoidLogger} from '@duckdb/duckdb-wasm'
window.SocoSql=async function(base,profile,dataset){
  const data=new URL('data/db/'+profile+'/',base)
  const url=file=>new URL('data/engine/'+file,base).href
  async function get(file){
    const r=await fetch(new URL(file,data))
    if(!r.ok)throw Error('Missing '+file)
    return r
  }
  const meta=await (await get('dataset.json')).json()
  if(meta.id!==dataset.id||meta.schema!==1||meta.tables.observations!==dataset.count*dataset.episodes*Object.values(dataset.sets).flat().length)
    throw Error('Dataset version mismatch')
  const worker=new Worker(url('duckdb-browser-eh.worker.js'))
  const db=new AsyncDuckDB(new VoidLogger(),worker)
  try{
    await db.instantiate(url('duckdb-eh.wasm'))
    const conn=await db.connect()
    for(const table of Object.keys(meta.tables)){
      if(!/^[a-z_]+$/.test(table))throw Error('Invalid table')
      const file=table+'.parquet'
      await db.registerFileBuffer(file,new Uint8Array(await (await get(file)).arrayBuffer()))
      await conn.query("CREATE VIEW "+table+" AS SELECT * FROM read_parquet('"+file+"')")
    }
    return {async profile(ids,run,entityIds,feature){
      const quote=s=>"'"+s.replaceAll("'","''")+"'"
      if(!ids.length)return []
      if(!ids.every(Number.isSafeInteger))throw Error('Invalid windows')
      const sql=`SELECT a.state_id AS code,count(*)::INTEGER AS n,avg(f.value) AS mean
        FROM observations o JOIN cluster_assignments a USING(observation_id)
        JOIN feature_values f USING(observation_id)
        WHERE a.run_id=${quote(run)} AND f.feature_id=${quote(feature)}
        AND o.entity_id IN (${entityIds.map(quote).join(',')})
        AND o.win IN (${ids.join(',')}) GROUP BY a.state_id ORDER BY a.state_id`
      const result=await conn.query(sql)
      return result.toArray().map(r=>r.toJSON())
    }}
  }catch(e){worker.terminate();throw e}
}

export default {
  render(host,{menu,features,condition:c,names,clips,real,count,step,duration}){
    if(clips){
      host.innerHTML=[
        menu('outcome','Feature',features,c.metric),
        c.metric==='state'?menu('state','State',names,c.code):'',
        menu('condition-chart','Show',{paired:'Both clips',delta:'Difference (B − A)'},c.chart),
        '<small class="clip-scope">A · 00:00–10:00 &nbsp; / &nbsp; B · 17:46–27:46</small>'
      ].join('')
      return
    }
    const bounds=Object.fromEntries(Array.from({length:count+1},(_,i)=>[i*step,`${i*step} s`]))
    const interval=(key,label,values)=>real?`<div class="bounds">${values.map((v,i)=>`<label class="field">${i?'Until (s)':label+' from (s)'}<input type="number" step="1" min="0" max="${duration}" id="${key+i}" value="${v}"></label>`).join('')}</div>`:`<div class="bounds">${menu(key+'0',label+' from',bounds,values[0])}${menu(key+'1','Until',bounds,values[1])}</div>`
    host.innerHTML=[
      menu('kind','Contrast',{phase:'Early vs late',rank:'Rank 1 vs ranks 2–4'},c.kind),
      menu('outcome','Outcome',{move:'Movement share',state:'State share',...features},c.metric),
      c.metric==='state'?menu('state','State',names,c.code):'',
      c.kind==='rank'?interval('period','Period',c.period):interval('a','A',c.a)+interval('b','B',c.b),
      menu('condition-chart','Show',{paired:'A and B',delta:'Change (B − A)'},c.chart)
    ].join('')
  }
}

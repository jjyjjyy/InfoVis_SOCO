const ExampleQuestions=(()=>{
  const mapping=(run,cluster,note,confidence='Tentative')=>({
    run_id:'oft-two-clips-v1/'+run,states:[cluster],confidence,note
  })
  const slow=()=>[
    mapping('stgcn','G01','Lowest group speed and spread.'),
    mapping('kmeans','G01','Similar speed to G03, greater spread.','Partial'),
    mapping('gmm','G01','Lowest speed in G01, smallest spread in G03.'),
    mapping('hmm','G01','Lowest mean group speed.')
  ]
  const slowRule='State with the lowest mean group speed across both recordings.'
  return [
    {id:'low-movement',title:'Which recording has more low-movement behavior?',behavior:'Low group movement',
      layer:'group',analysis_id:'recordings-stgcn',feature:'group.mean_speed',criterion:slowRule,mappings:slow(),
      note:'Mean group speed was 0.969 BL/s in Condition 1 and 0.512 BL/s in Condition 2.'},
    {id:'movement-phase',title:'Does low movement increase toward the end?',behavior:'Low group movement',
      layer:'group',analysis_id:'phase-stgcn',feature:'group.mean_speed',criterion:slowRule,mappings:slow(),
      note:'Mean speed fell from 0.772 to 0.603 BL/s.'},
    {id:'spacing',title:'Does the group spend more time close together in Condition 2?',behavior:'Compact group',
      layer:'group',analysis_id:'recordings-stgcn',feature:'group.spread',
      criterion:'State with the smallest mean distance to the group center across both recordings.',
      note:'Mean distance to the group center was 1.426 BL in Condition 1 and 1.335 BL in Condition 2.',
      mappings:[
        mapping('stgcn','G01','Lowest group speed and spread.','Partial'),
        mapping('kmeans','G03','Smallest spread, similar speed to G01.'),
        mapping('gmm','G03','Smallest spread in G03, lowest speed in G01.'),
        mapping('hmm','G03','Smallest mean group spread.')
      ]}
  ]
})()
if(typeof module!=='undefined')module.exports=ExampleQuestions

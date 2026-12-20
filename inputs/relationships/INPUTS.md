# Cluster relationships

Use the [behavior table](../INPUTS.md#behavior).

| View | Match within a recording |
| --- | --- |
| State transitions | Same subject, layer and run. Adjacent windows only. |
| Method match | Same subject, layer and interval across runs |
| Cross-layer | Same run and interval across layers |
| Similarity or centroid distance | One or more numeric columns |

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed,turn
rec01,m1,individual,0,1,mx,rest,1,3
rec01,m1,individual,1,2,mx,walk,7,5
rec01,m1,individual,0,1,my,07,1,3
rec01,m1,individual,1,2,my,03,7,5
rec01,m1-m2,pair,0,1,mx,near,2,4
rec01,m1-m2,pair,1,2,mx,apart,4,7
```

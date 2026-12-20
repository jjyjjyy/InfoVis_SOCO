# Cluster relationships

[Behavior table](../INPUTS.md#behavior)

| Chart | Required observations |
| --- | --- |
| State transitions | Same recording, subject, layer and run. Previous end equals next start. |
| Method match | Same recording, subject, layer and interval. Different run_id. |
| Cross-layer | Same recording, run and interval. Different layer. |
| Cluster similarity / centroid distance | At least one numeric column. |

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed,turn
rec01,m1,individual,0,1,mx,rest,1,3
rec01,m1,individual,1,2,mx,walk,7,5
rec01,m1,individual,0,1,my,07,1,3
rec01,m1,individual,1,2,my,03,7,5
rec01,m1-m2,pair,0,1,mx,near,2,4
rec01,m1-m2,pair,1,2,mx,apart,4,7
```

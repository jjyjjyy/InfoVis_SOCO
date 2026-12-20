# Cluster information

[Behavior table](../INPUTS.md#behavior) with one numeric column per measurement.

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed,jitter,distance,max_speed,pos_x,pos_y
rec01,mouse1,individual,0,1,model-x,rest,1.2,0.4,1.2,2.5,0.21,0.57
rec01,mouse1,individual,1,2,model-x,walk,8.4,,8.4,12.3,0.39,0.47
```

Spatial occupancy uses `pos_x, pos_y` from (0, 0) at the top left to (1, 1) at the bottom right.

Without measurements, only counts and time are available.

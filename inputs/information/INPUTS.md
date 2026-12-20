# Cluster information

Add numeric columns to the [behavior table](../INPUTS.md#behavior). Leave missing values blank.

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed,jitter,distance,max_speed,pos_x,pos_y
rec01,mouse1,individual,0,1,model-x,rest,1.2,0.4,1.2,2.5,0.21,0.57
rec01,mouse1,individual,1,2,model-x,walk,8.4,,8.4,12.3,0.39,0.47
```

For location, scale `pos_x, pos_y` from 0 to 1. The origin is the top left.
Without measurements, use counts and duration.

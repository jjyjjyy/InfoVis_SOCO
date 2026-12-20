# Cluster results & replay

Use the [behavior table](../INPUTS.md#behavior). Optional `embedding_x, embedding_y` set each model's axes.

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,embedding_x,embedding_y
rec01,mouse1,individual,0,1,model-x,rest,-0.8,1.4
rec01,mouse1,individual,1,2,model-x,walk,0.3,2.1
```

Without embeddings, the first two measurements set X and Y.
With one or none, Y is start time. X is the measurement or duration.

## t-SNE

Use one map per layer. Give every window the same coordinates across runs.

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed,turn_rate,tsne_x,tsne_y
rec01,mouse1,individual,0,1,model-x,rest,0.1,12,-2.6,7.1
rec01,mouse1,individual,0,1,model-y,S03,0.1,12,-2.6,7.1
```

To create a map, use NumPy and scikit-learn 1.5 or later. Import `mapped.csv`.

```sh
python tools/tsne.py observations.csv mapped.csv --layer individual --features speed turn_rate
```

## Video and pose

Use one video per recording. Supported extensions are WebM, MP4, M4V, MOV and OGV.
The browser must support the codec. Playback starts at clip second zero.

Save one pose CSV per recording, such as `pose/rec01.csv`.

```csv
recording_id,clip_s,member_id,keypoint,x,y,parent
rec01,0,mouse1,center,0.45,0.52,
rec01,0,mouse1,nose,0.51,0.45,center
```

- One row per time, member and keypoint. Use `0 <= clip_s < last end_s`.
- Scale both coordinates from 0 to 1. The origin is the top left.
- Optional `parent` names a point on the same member at that time.

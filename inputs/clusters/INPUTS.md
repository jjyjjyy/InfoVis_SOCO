# Cluster results & replay

[Behavior table](../INPUTS.md#behavior)

| Numeric columns | Default X / Y |
| --- | --- |
| embedding_x, embedding_y | Embedding coordinates |
| Two or more | First two columns |
| One | Measurement / start time |
| None | Duration / start time |

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,embedding_x,embedding_y
rec01,mouse1,individual,0,1,model-x,rest,-0.8,1.4
rec01,mouse1,individual,1,2,model-x,walk,0.3,2.1
```

## t-SNE

`tsne_x` and `tsne_y` are display coordinates. Use one map per layer. Use the same coordinates across runs for a given `recording_id, entity_id, layer, start_s, end_s`. Supply both values for every observation in the layer. A missing map leaves Measurements available.

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed,turn_rate,tsne_x,tsne_y
rec01,mouse1,individual,0,1,model-x,rest,0.1,12,-2.6,7.1
rec01,mouse1,individual,0,1,model-y,S03,0.1,12,-2.6,7.1
```

Optional preprocessing with NumPy and scikit-learn 1.5 or later. Use a new output path. Load the result in place of the input CSV.

```sh
python tools/tsne.py observations.csv mapped.csv --layer individual --features speed turn_rate
```

## videos/rec01.webm

One browser-compatible video per recording (webm, mp4, m4v, mov or ogv). Frame zero starts at clip time 0. The source offset `origin_s` only locates the original clip.

## pose/rec01.csv

```csv
recording_id,clip_s,member_id,keypoint,x,y,parent
rec01,0,mouse1,center,0.45,0.52,
rec01,0,mouse1,nose,0.51,0.45,center
```

- One recording per file. Use the full `recording_id`.
- `0 <= clip_s < last end_s`.
- One row per `clip_s, member_id, keypoint`. No embedded newlines.
- `x, y` in [0, 1] across the full frame, measured from the top left.
- Optional `parent` names another point on this member at this time.

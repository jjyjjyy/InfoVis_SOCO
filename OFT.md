# Open-field example

Each recording shows four mice in 600 one-second windows. Ranks apply within one recording.

| Clip | Source | Source time | Tracking starts at frame |
| --- | --- | --- | ---: |
| Condition 1 (clip-a) | 250807_cage5 | 00:00-10:00 | 2427 |
| Condition 2 (clip-b) | 250807_cage6 | 17:46-27:46 | 1628 |

Skeletons run at 30 Hz. Use **Link video** or put `clip-a.webm` and `clip-b.webm` in `local-clips/`.

## What changes across models?

Open **Analysis > Condition comparison**. Check the [state definitions](data/clips/questions.js).

- **Low movement** uses the lowest mean group speed.
- **Compact group** uses the smallest mean distance to the group center.

| Model | Low movement (s) | Compact group (s) | Change in low movement (pp) |
| --- | ---: | ---: | ---: |
| ST-GCN | 52 / 314 | 52 / 314 | +15.4 |
| Window summary | 101 / 150 | 238 / 342 | -4.6 |
| Gaussian mixture | 62 / 224 | 144 / 195 | -2.9 |
| Temporal HMM | 46 / 201 | 172 / 213 | 0.0 |

Seconds are shown as clip-a / clip-b.
Change is the last two minutes minus the first two, in percentage points (pp).
Only two recordings are paired. All four Holm-adjusted p-values are 1.00.

Replay **clip-b, 09:21-10:00**. All models label these 39 seconds as compact.
Only ST-GCN also labels them as low movement.

## Axes

| Layer | X | Y | Windows | States |
| --- | --- | --- | ---: | ---: |
| Individual | Speed (BL/s) | Turn rate (degrees/s) | 4,800 | 4 |
| Pair | Distance (BL) | Closing speed (BL/s) | 7,200 | 10 |
| Group | Mean distance to center (BL) | Mean speed (BL/s) | 1,200 | 5 |

BL is the 90th percentile of each mouse's nose-to-tail length. Pairs and groups use the member average.
Positive closing speed means the pair moved closer. Each subject has 1,198 transitions across both clips.

## Models

Training used five recordings. Model selection and evaluation used two each.
The evaluation data also guided feature design. Treat the scores as exploratory.

- ST-GCN uses six body points at 10 Hz. The search covered 2-16 states and three seeds.
- Window summary uses K-means on six measurements. Gaussian mixture uses the same inputs.
- Temporal HMM adds transitions. It uses earlier and later observations.

All models share the state counts. Check behavior before matching state IDs.
[t-SNE](inputs/clusters/INPUTS.md#t-sne) uses the six measurements. Its axes have no physical units.

## Saved analyses

Two reports compare one-minute bins. A third predicts the source recording from 30-second state shares.
Five time blocks define the test folds. Training excludes adjacent clips. [ST-GCN](data/clips/analyses/source-stgcn.json) identified 38 of 40 clips.
This score covers only these two recordings. Both group and recording phase differ.

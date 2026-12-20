# Open-field example

## What the site displays

Two recordings of four mice each. Each excerpt starts at 0 s in the player.

| Condition | Source | Source interval | First source frame at tracking onset |
| --- | --- | --- | ---: |
| Condition 1 (clip-a) | 250807_cage5 | 00:00-10:00 | 2427 |
| Condition 2 (clip-b) | 250807_cage6 | 17:46-27:46 | 1628 |

Each clip contributes 600 one-second windows. A fixed subject has 1,200 windows and **1,198 adjacent transitions** across the two clips. The last second of clip-a has no successor. The same rule applies at the end of clip-b.

Each window has four individual observations, six unordered pairs and one group. This gives 13,200 observations and 52,800 assignments across four methods. Rank identifies a mouse within its own recording only.

Skeletons use 30 Hz coordinates. Open `index.html` directly to use the matching videos in `local-clips/clip-a.webm` and `local-clips/clip-b.webm`. On GitHub Pages or in a copy without those files, **Link video** accepts the original clips from your computer and checks their SHA-256 digests. External projects use their own recording IDs.

## Read the axes

One body length (BL) is the 90th percentile of nose-to-tail distance for one mouse across its source recording. Pair and group distances use the mean BL of their members.

| Layer | Horizontal | Vertical |
| --- | --- | --- |
| Individual | Body-center speed (BL/s) | Absolute turn rate of the tail-to-neck axis (degrees/s) |
| Pair | Mean center-to-center distance (BL) | Closing speed (BL/s). Positive means closer at the end. |
| Group | Mean distance from the group center (BL) | Mean speed of the four mice (BL/s) |

The charts show two measurements. The models use additional features, so points can overlap even when their colors differ.

### t-SNE

Each layer has one shared map across the two clips and all four models. The inputs are the six window measurements used by Window summary, standardized within the layer.

| Map | Windows | Measurements |
| --- | ---: | --- |
| Individual | 4,800 | Speed, turn rate, displacement, movement extent, body length, body length SD |
| Pair | 7,200 | Distance, closing speed, distance SD, faster speed, slower speed, alignment |
| Group | 1,200 | Spread, mean speed, speed SD, spread change, closest distance, farthest distance |

Coordinates use Euclidean t-SNE with PCA initialization, perplexity 30, seed 42 and up to 1,000 iterations. `python tools/tsne.py --example` rebuilds [the coordinates](data/clips/tsne.js). The bundled file was computed with scikit-learn 1.9.0.

Nearby points can suggest similar measurements. The axes have no physical units. The plot does not measure cluster quality or show the hidden states of the ST-GCN encoder. Changing a label, subject or selection leaves the map fixed.

### Window measurements

Within each second, ten samples at 10 Hz give nine movement steps. Path length divided by 0.9 s gives speed. Displacement joins the endpoints. Maximum speed uses the fastest step across members. Jitter is the RMS deviation from the midpoint of the neighboring positions, in percent BL. Turns and tracking noise can both increase it. Cluster information reports sample SD across windows.

## How the assignments were computed

The full source set had nine recordings of 1,666 complete seconds each. The final 20 of 50,000 frames were dropped. Five recordings were used for training, two for selection and two for evaluation. Only excerpts of the last two are included here.

- **ST-GCN** encodes six body points at 10 Hz. The pair encoder combines both member orders and uses one second of context on either side. Group features pool the four individual and six pair representations.
- **Window summary** applies K-means to six standardized measurements per window. For pairs these are distance, closing speed, distance SD, faster and slower member speeds, and motion-weighted alignment.
- **Gaussian mixture** models the same features with a mean and full covariance per cluster.
- **Temporal HMM** keeps those emissions and learns transitions. Labels use posterior probabilities from both earlier and later observations in the source recording.

The ST-GCN search covered 2-16 clusters per layer and three seeds. Candidates needed at least 1% occupancy per cluster on validation data, positive agreement across seeds and positive error reduction relative to one center. The smallest count within one standard error of the best product of agreement and error reduction was retained. The other methods use the same counts for comparison.

| Layer | Clusters | Mean adjusted Rand index across seeds on the two full evaluation recordings |
| --- | ---: | ---: |
| Individual | 4 | 0.821 |
| Pair | 10 | 0.829 |
| Group | 5 | 0.858 |

Adjusted Rand index measures whether pairs of observations stay together after refitting, independent of label names. A value of 1 means identical partitions. Early results on the evaluation recordings informed feature development. Treat the scores as exploratory.

ST-GCN IDs follow median training speed. Summary and mixture IDs maximize agreement with ST-GCN on training data. The HMM inherits the mixture IDs. Check the same windows and the replay before assigning a behavioral interpretation.

## Research questions

The example [annotations](data/clips/questions.js) use the state with the lowest mean group speed in each method. The profiles pool all 1,200 one-second windows. All four assignments happen to use G01. The first and last two minutes use the same assignments, with 240 group-seconds per condition.

| Method | Low movement in Condition 1 | Low movement in Condition 2 | First vs last 2 min, change in percentage points | Compact group in Condition 1 | Compact group in Condition 2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| ST-GCN | 52 s | 314 s | +15.4 | 52 s | 314 s |
| Window summary | 101 s | 150 s | -4.6 | 238 s | 342 s |
| Gaussian mixture | 62 s | 224 s | -2.9 | 144 s | 195 s |
| Temporal HMM | 46 s | 201 s | 0.0 | 172 s | 213 s |

In Condition 1 the low-movement share rises in all four methods. In Condition 2 the changes are +28.3, -21.7, -12.5 and -4.2 percentage points in table order. To check the Window summary definition, include G03 with G01 in the second question. The pooled change goes from -4.6 to +9.6 percentage points. This broader definition includes the most compact state.

A compact group uses the smallest mean distance to the group center, G01 for ST-GCN and G03 for the other methods. In Condition 2 at 09:21-10:00 the mean speed is 0.249 BL/s and the mean distance is 0.706 BL. All four assignments count the full 39 s as compact. Only ST-GCN also counts it as low movement. A zero for this annotation can still correspond to slow movement on video.

The first and last two minutes share two recording IDs. For low movement, ST-GCN changes from 84/240 s to 121/240 s. Both recordings increase. Two of the four sign assignments are as extreme as the observed difference (p = 0.50). All four methods have Holm p = 1.00. A comparison between the two full clips has only one recording per condition, so no p-value is estimated.

The two recordings come from different groups and phases. These examples describe the two excerpts. State assignments are provisional and the measurements used to choose them cannot independently validate the interpretation.

## Saved analyses

[tools/example-results.cjs](tools/example-results.cjs) produces two comparisons and one source classifier per model on the group layer.

| Result | Unit | Sample |
| --- | --- | --- |
| Condition 1 vs Condition 2 | 1 min | 10 intervals per recording |
| First vs last 2 min | 1 min | 4 intervals per condition across both recordings |
| Recording identity / State shares | 30 s | 20 clips per recording |

Each estimate subtracts the first condition mean from the second. State shares use percentage points. The sample sizes count intervals. The saved example has no significance test.

Two measures compare models without matching state IDs.

- State share shift is half the sum of absolute differences in mean state shares between conditions, computed within each model. ST-GCN gives 43.7% and Window summary 27.7%. Each matched minute has equal weight.
- Grouping difference is the fraction of window pairs assigned to the same state by only one model (one minus the Rand index). The orange lane shows each window's disagreement with the other windows in its clip.

The classifier uses five consecutive time blocks per recording. Each fold holds out the same block in both recordings and drops one neighboring clip on each side from training. Cluster assignments stay fixed. The binary logistic model weights recordings equally. Balanced accuracy is the average of the two test recalls.

ST-GCN state shares identify 19 of 20 clips from each recording. The two recordings differ in animals and recording phase, so this score describes recording identity only.

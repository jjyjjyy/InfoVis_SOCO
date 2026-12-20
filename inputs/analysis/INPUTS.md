# Analysis

Start with a [behavior table](../INPUTS.md#behavior). Choose the input for your task.

| Task | Input |
| --- | --- |
| Compare behavior across conditions | [Conditions and annotations](CONTEXT.md) or [questions](#research-questions) |
| View saved estimates | [Comparison](#comparison) |
| Inspect predictions | [Classification](#classification) or [schema 2](PREDICTION.md#schema-2) |
| Label two conditions locally | [Quick analysis](#quick-analysis) |

## Research questions

Add `questions` to `project.json`. Map each behavior to states in each run.

```text
{
  "questions": [{
    "id":"walk-onset", "title":"Does walking increase after onset?",
    "behavior":"Walking", "layer":"individual", "analysis_id":"speed-01",
    "mappings":[
      {"run_id":"model-x","states":["walk"],"confidence":"Reviewed"},
      {"run_id":"model-y","states":["03"],"confidence":"Tentative"}
    ]
  }]
}
```

Use one source per question. Choose `analysis_id` for saved clips or `recordings` for whole recordings.
Use `split_recording` for two equal halves. Optional fields include `criterion`, `feature` and `note`.

## Saved reports, schema 1

Save one JSON per result in `analyses/`. Give each a unique `analysis_id`.
Match `run_id` and `layer` to the behavior table. The picker shows `title`.

## Comparison

```json
{
  "schema": 1, "type": "comparison",
  "analysis_id": "speed-01", "title": "Speed before and after onset",
  "run_id": "model-x", "layer": "individual",
  "conditions": [{"id":"A","name":"Before"},{"id":"B","name":"After"}],
  "parameters": {"direction":"After - Before"},
  "effects": [
    {"effect_id":"speed","metric":"Mean speed","unit":"cm/s","a":1.2,"b":7.8,"estimate":6.6,"n_A":1,"n_B":2}
  ],
  "clips": [
    {"clip_id":"c1","recording_id":"rec01","entity_id":"mouse1","start_s":0,"end_s":1,
     "condition":"A","values":{"speed":1.2}},
    {"clip_id":"c2","recording_id":"rec01","entity_id":"mouse1","start_s":1,"end_s":3,
     "condition":"B","values":{"speed":7.8}}
  ]
}
```

- Each effect needs `effect_id, metric, unit, estimate`.
- Add `contrast` for three or more conditions.
- `"contrast":["A","B"]` means B minus A. Optional fields include `ci_low, ci_high, p_adj, members, interpretation`.
- Clips are optional. Use effect IDs as keys in `values`. Give repeated units the same `group_id`.
- Edits to annotations leave saved estimates unchanged.

## Classification

```json
{
  "schema": 1, "type": "classification",
  "analysis_id": "source-01", "title": "Recording phase",
  "run_id": "model-x", "layer": "individual",
  "conditions": [{"id":"A","name":"Before"},{"id":"B","name":"After"}],
  "states": ["rest","walk"],
  "metrics": {"balanced_accuracy":1},
  "clips": [
    {"clip_id":"c1","recording_id":"rec01","entity_id":"mouse1","start_s":0,"end_s":1,
     "condition":"A","predicted":"A","split":"test","probability_B":0.2,"shares":[1,0]},
    {"clip_id":"c2","recording_id":"rec01","entity_id":"mouse1","start_s":1,"end_s":3,
     "condition":"B","predicted":"B","split":"test","probability_B":0.8,"shares":[0,1]}
  ]
}
```

Use unique clip IDs. Match recording, subject and interval to the table.
Use class IDs for `condition` and `predicted`. Set `split` to `train`, `validation` or `test`.

- Optional `shares` follow `states` order and sum to 1.
- Use `probability_B` for the second of two classes. For more classes, use [probabilities](PREDICTION.md#three-to-five-classes).
- Balanced accuracy is the mean test recall across classes.

## Matched runs

Use different run IDs. Match the question, layer, settings, conditions and clips.
For predictions, match test folds. For effects, match ID, metric, unit and contrast.
Effects tied to a single `state_id` stay in their original report.

## Linked CSVs

Replace arrays with `"files":{"clips":"clips.csv","predictions":"predictions.csv"}`.
Keep CSVs beside the JSON. Select them together in **Add data**.

| Key | Columns |
| --- | --- |
| clips, effects | Same fields as JSON. Encode arrays and maps as JSON. |
| predictions | clip_id, predicted, split. Optional fold and probability_B |
| members | effect_id, clip_id |
| metrics | metric, value |
| rows | [Custom fields](../../templates/dashboard/module.json) and optional clip_id |

## Quick analysis

### labels.csv

```csv
segment_id,recording_id,start_s,end_s,condition,group_id
s1,rec01,0,1,A,mouse1
s2,rec01,1,3,B,mouse1
```

Use `A`, `B` or `Exclude`. Each segment needs a unique ID.
Prediction requires `group_id`. For one subject, add both `layer` and `entity_id`.

<details>
<summary>Example labels for the first and last two minutes</summary>


```csv
segment_id,recording_id,start_s,end_s,condition,group_id
a1,oft-two-clips-v1/clip-a,0,120,A,rec-a
a2,oft-two-clips-v1/clip-a,480,600,B,rec-a
b1,oft-two-clips-v1/clip-b,0,120,A,rec-b
b2,oft-two-clips-v1/clip-b,480,600,B,rec-b
```

</details>

## External analysis

Use **Export inputs**.
Keep `run_id` and the signature. Import files with the same `result_id` together.

| File | Required columns |
| --- | --- |
| predictions.csv | result_id, clip_id, run_id, predicted, split |
| effects.csv | result_id, effect_id, run_id, layer, metric, estimate, unit, n_A, n_B |
| members.csv | result_id, effect_id, clip_id |

In `result.json`, give the method. Predictions need `split_unit` and `validation`.
Effects need `analysis_unit` and `direction`. Include `correction` for adjusted p-values.

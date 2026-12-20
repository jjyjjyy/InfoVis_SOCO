# Analysis

Current inputs are listed below. For a working prediction file see [Classification example](PREDICTION.md#working-example).

- [Shared conditions and annotations](CONTEXT.md) in `project.json`
- [Prediction results, schema 2](PREDICTION.md#schema-2) in `analyses/*.json`

## Research questions

[Behavior table](../INPUTS.md#behavior) and optional `questions` in `project.json`.

```text
{
  "questions": [{
    "id": "walk-onset", "title": "Does walking increase after onset?",
    "behavior": "Walking", "layer": "individual", "analysis_id": "speed-01",
    "feature": "speed", "criterion": "Forward locomotion",
    "mappings": [
      {"run_id":"model-x","states":["walk"],"confidence":"Tentative"},
      {"run_id":"model-y","states":["03"],"confidence":"Partial","note":"Includes turns"}
    ],
    "note": "Review turns in the video."
  }]
}
```

- Unique `id`. One layer per question. One mapping per included run.
- One interval source per question.
  - `"analysis_id":"speed-01"` uses all conditions and clip times of a saved comparison.
  - `"recordings":["rec01","rec02"]` uses one condition per recording (two or more).
  - `"split_recording":"rec01"` uses two equal halves.
- `states` holds one or more state IDs from that run. `confidence` is `Tentative`, `Partial` or `Reviewed`.
- Optional `feature` (measurement column), `criterion` and analyst `note`. A mapping note describes the state selection.
- Definitions select existing labels. The viewer computes summaries over shared observations. Selecting a time bin seeks the player and preserves the condition totals. No measurement is selected by default.

## Saved reports, schema 1

One JSON per result under `analyses/`.

| Field | Value |
| --- | --- |
| schema | 1 |
| type | comparison / classification / registered result_type |
| analysis_id | Unique within project |
| title | Result picker label |
| run_id, layer | Match the behavior table |
| conditions | comparison and classification require at least two named conditions with distinct id values |
| model, parameters, note | Optional model label, nested settings and text. [Analysis details](PREDICTION.md#analysis-details) also displays custom JSON keys |
| question_id, question_title | Shared question ID and optional display text for saved comparisons |
| states | Ordered state IDs. Required with shares. |

## comparison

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
    {"clip_id":"c1","recording_id":"rec01","entity_id":"mouse1","start_s":0,"end_s":1,"condition":"A","values":{"speed":1.2}},
    {"clip_id":"c2","recording_id":"rec01","entity_id":"mouse1","start_s":1,"end_s":3,"condition":"B","values":{"speed":7.8}}
  ]
}
```

- Required in `effects[]` - effect_id, metric, unit, estimate. For three or more conditions, include a contrast such as `"contrast":["A","B"]` in each row.
- Optional - state_id, a, b, n_A, n_B, ci_low and ci_high, p_adj, members (clip IDs), interpretation (analyst text).
- To compare saved estimates across runs, give each report a distinct `run_id` and `analysis_id`. Match `question_id`, layer, parameters, conditions, effect ID, metric, unit and ordered contrast. Include the same dataset and definition references when applicable. Clip lists must match if supplied.
- Use a shared behavior-level effect key, e.g. `compact_share`. Effects with a `state_id` stay in the original report. Estimates, intervals and interpretations come from the file.
- Optional `clips[]` - key values by effect_id. Order shares by states. Optional string `group_id` identifies the experimental unit. Use the same ID across repeated measures.

## classification

```json
{
  "schema": 1, "type": "classification",
  "analysis_id": "source-01", "title": "Recording phase",
  "run_id": "model-x", "layer": "individual",
  "conditions": [{"id":"A","name":"Before"},{"id":"B","name":"After"}],
  "states": ["rest","walk"],
  "metrics": {"balanced_accuracy":1},
  "clips": [
    {"clip_id":"c1","recording_id":"rec01","entity_id":"mouse1","start_s":0,"end_s":1,"condition":"A","predicted":"A","split":"test","probability_B":0.2,"shares":[1,0]},
    {"clip_id":"c2","recording_id":"rec01","entity_id":"mouse1","start_s":1,"end_s":3,"condition":"B","predicted":"B","split":"test","probability_B":0.8,"shares":[0,1]}
  ]
}
```

| clips[] | Value |
| --- | --- |
| clip_id | Unique within result |
| recording_id, entity_id | Match the observations. Omit entity_id for a single subject. |
| start_s, end_s | Clip seconds, start inclusive and end exclusive |
| condition | conditions[].id |
| shares | Optional. Same order as states, sum 1. |
| predicted, split | Required for classification. Class ID and train / validation / test. |
| probabilities | Optional JSON map keyed by all condition IDs. Values in [0,1], sum 1 within 0.001. Omit probability_B when supplied. |
| fold, probability_B | Optional. Probability of the second class in [0, 1] for binary results. |

Optional `metrics.balanced_accuracy` must equal the mean per-class test recall.

## Matched runs

| Match | Fields |
| --- | --- |
| Results | Different run_id. Same type, layer, question_id, parameters, condition IDs and names |
| Clips | recording_id, entity_id, start_s, end_s, condition, fold. Unique intervals, microsecond precision |
| Prediction | split = test on both sides |
| State share shift | Two conditions, shares on every matched clip |
| Numeric effects | Same effect_id, metric, unit and ordered contrast. Omit state_id. Clip values keyed by effect_id |

## Custom dashboard

[Manifest](../../templates/dashboard/module.json) / [Result JSON](../../templates/dashboard/example.json)

| Field | Value |
| --- | --- |
| result_type | Unique lowercase key in module.json. Matches type in result JSON |
| result_schema | version = 1, fields keyed by column name |
| fields | type = number / string / boolean. Optional label, unit, optional, numeric min and max |
| rows | Non-empty array of objects with declared fields. Optional clip_id links to clips |
| clips | Optional. clip_id, recording_id, start_s, end_s. Add entity_id for multiple subjects and condition if conditions are declared |

## Linked CSVs

Replace inline arrays with adjacent CSV files. Select them together in **Add data**.

`"files": {"clips":"clips.csv","predictions":"predictions.csv"}`

| Key | Columns |
| --- | --- |
| clips, effects | Same names as above. Encode shares, values and contrast as JSON strings. |
| predictions | clip_id, predicted, split. Optional probability_B and fold. |
| members | effect_id, clip_id |
| rows | Custom fields, optional clip_id. Boolean values use true or false |
| metrics | metric, value |

Saving consolidates each result into one JSON file.

## Quick analysis

### labels.csv

```csv
segment_id,recording_id,start_s,end_s,condition,group_id
s1,rec01,0,1,A,mouse1
s2,rec01,1,3,B,mouse1
```

First and last two minutes in the example

```csv
segment_id,recording_id,start_s,end_s,condition,group_id
a1,oft-two-clips-v1/clip-a,0,120,A,rec-a
a2,oft-two-clips-v1/clip-a,480,600,B,rec-a
b1,oft-two-clips-v1/clip-b,0,120,A,rec-b
b2,oft-two-clips-v1/clip-b,480,600,B,rec-b
```

| Column | Value |
| --- | --- |
| segment_id | Unique interval ID |
| recording_id | Match observations.csv |
| start_s, end_s | Clip seconds, start inclusive and end exclusive |
| condition | A / B / Exclude. The first two codes default to Condition 1 and Condition 2. |
| group_id | Independent experimental unit. Required for condition prediction. |
| layer, entity_id | Optional pair of fields for subject-specific labels |
| condition_name | Optional. One name per condition. |

## Signal analysis

Placeholder only. This dashboard accepts no files.

## Quick analysis / External results

Use **Export inputs**. Keep the run_id and signature in `result.json`. Select files with the same result_id together.

| File | Required | Optional |
| --- | --- | --- |
| predictions.csv | result_id,clip_id,run_id,predicted,split | probability_B,fold |
| effects.csv | result_id,effect_id,run_id,layer,metric,estimate,unit,n_A,n_B | state_id,ci_low,ci_high,p_adj |
| members.csv | result_id,effect_id,clip_id | |

- Supply predictions, effects or both. Use members to link effects to clips.
- Use clip_id from clips.csv. The saved codes A and B map to Condition 1 and Condition 2 by default. Split train, validation or test. Probability in [0, 1].
- Predictions require method, split_unit and validation in result.json.
- Effects require method, analysis_unit and direction. Include confidence for intervals and correction for adjusted p-values.

# Prediction results

| Format | Reader |
| --- | --- |
| [Classification, schema 1](INPUTS.md#classification) | Prediction results |
| [Prediction, schema 2](#schema-2) | Prediction results |

## Working example

Use the [sample observations](../INPUTS.md#behavior) and save this as `analyses/activity.json`.
The two rows illustrate the file format. They are not a performance benchmark.

```json
{
  "schema": 1,
  "type": "classification",
  "analysis_id": "activity-x-01",
  "question_id": "activity",
  "title": "Activity from state shares",
  "run_id": "model-x",
  "layer": "individual",
  "model": "Model X",
  "parameters": {
    "target": "Activity category",
    "method": "Logistic regression",
    "features": "State shares",
    "clip_s": 1,
    "validation": "Held-out recordings"
  },
  "conditions": [{"id":"quiet","name":"Quiet"},{"id":"active","name":"Active"}],
  "states": ["rest","walk"],
  "metrics": {"balanced_accuracy":1.0},
  "clips": [
    {"clip_id":"t0","recording_id":"rec01","entity_id":"mouse1","start_s":0,"end_s":1,"split":"test","fold":1,"condition":"quiet","predicted":"quiet","probability_B":0.1,"shares":[1,0]},
    {"clip_id":"t1","recording_id":"rec01","entity_id":"mouse1","start_s":1,"end_s":2,"split":"test","fold":1,"condition":"active","predicted":"active","probability_B":0.8,"shares":[0,1]}
  ]
}
```

`probability_B` refers to the second class, here `active`. For multiple classes, use `probabilities` keyed by condition ID. `parameters` accepts nested objects.
The [OFT example](../../data/clips/analyses/source-stgcn.json) uses ST-GCN assignments and an L2 logistic regression classifier.

## Analysis details

| Row | Source |
| --- | --- |
| ID | `analysis_id` |
| Layer | `layer` |
| Clip s | `parameters.clip_s`, `clip_s` or the prediction input duration. Otherwise measured from clip or input ranges. Mixed lengths display `Variable` |
| Condition names | Ordered names from the referenced condition set, `conditions` or `condition_names`. For example, `[Quiet, Active]` |

Other rows follow the JSON keys. Arrays of observations and scores show row counts. Use the JSON download for all rows. Class labels stay separate from experimental conditions.

## Schema 2

In a [project](../INPUTS.md#projectjson) with observations, use **Project > Manage files > Add data**.
Select JSON and any sidecar CSV together. Open **Analysis > Prediction results**. The module also reads schema 1.

One saved execution per `analyses/<analysis_id>.json`. The external program fits and scores the model.
The JSON describes the completed run. The viewer never executes its contents.
Keep the existing [project manifest](../INPUTS.md#projectjson) and file type `analysis`.

Synthetic example. The target is a new movement onset during the next five-second target window.
Each input ends 15 seconds before that window starts.

```json
{
  "schema": 2,
  "type": "prediction",
  "analysis_id": "onset-x-gap15-r1",
  "question_id": "onset-forecast",
  "title": "Movement onset from earlier behavior",
  "dataset_id": "demo-session-v1",
  "run_id": "model-x",
  "layer": "individual",
  "task": {
    "kind": "classification",
    "target": "At least one movement onset in the target window",
    "classes": [{"id":"no","name":"No onset"},{"id":"yes","name":"Onset"}],
    "positive_class": "yes"
  },
  "predictor": {"name":"Logistic regression","version":"1.0"},
  "validation": {"method":"Held-out recordings","split_unit":"recording","split_id":"holdout-1"},
  "parameters": {
    "features": ["state_share","mean_speed"],
    "input_duration_s": 10,
    "gap_s": 15,
    "target_duration_s": 5,
    "threshold": 0.5,
    "fit": {"penalty":"l2","C":1.0,"seed":7}
  },
  "parameter_info": [
    {"path":["gap_s"],"label":"Input end to target start","unit":"s"},
    {"path":["fit","C"],"label":"Inverse regularization strength"}
  ],
  "metrics": [
    {"id":"brier","name":"Brier score","split":"test","value":0.185,"unit":"score","better":"lower","n":2,"sample_unit":"target window","baseline":{"name":"Constant p = 0.5","value":0.25}}
  ],
  "cases": [
    {
      "case_id":"w01","split":"test","recording_id":"rec01","entity_id":"mouse1",
      "input_range_s":[35,45],"target_range_s":[60,65],
      "observed":"yes","predicted":"no","probabilities":{"no":0.6,"yes":0.4}
    },
    {
      "case_id":"w02","split":"test","recording_id":"rec01","entity_id":"mouse1",
      "input_range_s":[95,105],"target_range_s":[120,125],
      "observed":"no","predicted":"no","probabilities":{"no":0.9,"yes":0.1}
    }
  ]
}
```

### Three to five conditions

In schema 1, use `conditions`, `clips[].condition` and `clips[].predicted`. In schema 2, use `task.classes`, `cases[].observed` and `cases[].predicted`. Each label is an ID. A probability map contains every class exactly once. For a multiclass result, omit `positive_class` and any binary threshold. The example below shows only the class fields. Retain case IDs and recording times.

```text
{
  "task": {
    "kind": "classification",
    "classes": [{"id":"pre","name":"Before"},{"id":"during","name":"During"},{"id":"post","name":"After"}]
  },
  "cases": [{
    "observed": "post", "predicted": "during",
    "probabilities": {"pre":0.05,"during":0.7,"post":0.25}
  }]
}
```

For four or five classes, extend the list and map. The matrix uses declared class order. Schema 2 can also group cases by `condition_id`, independent of the target class. Use `condition_ref` or a named `conditions` array for those group labels.

### Summary only

Synthetic regression report. It has no experimental conditions, cluster assignments or case rows.
The viewer shows the score and all arguments. Error plots, per-case comparison and replay are unavailable.

```json
{
  "schema": 2,
  "type": "prediction",
  "analysis_id": "speed-r1",
  "question_id": "speed-forecast",
  "title": "Mean speed in the next second",
  "dataset_id": "demo-session-v1",
  "task": {"kind":"regression","target":"Mean speed in the next second","unit":"cm/s"},
  "predictor": {"name":"Linear regression"},
  "validation": {"method":"Held-out recordings","split_unit":"recording","split_id":"holdout-1"},
  "parameters": {
    "features": ["displacement","turn_rate"],
    "input_duration_s": 3,
    "gap_s": 0,
    "target_duration_s": 1,
    "preprocessing": {"standardize":false,"smoothing":null}
  },
  "metrics": [
    {"id":"mae","name":"Mean absolute error","split":"test","value":1.4,"unit":"cm/s","better":"lower","n":120,"sample_unit":"target window"}
  ]
}
```

### Required fields

| Field | Type and meaning |
| --- | --- |
| schema, type | `2`, `"prediction"` |
| analysis_id, title | Immutable result ID unique in the project, display title |
| question_id, dataset_id | Stable question ID and versioned input dataset ID. Shared by comparable runs |
| task | `kind`. Classification adds ordered `classes` with unique IDs and names. Regression adds `unit`. Other kinds retain their original names |
| metrics or cases | At least one nonempty array. Omit unavailable arrays |

### Optional fields

| Field | Meaning |
| --- | --- |
| task.target | Prediction target. The title is used when omitted |
| predictor | Method `name` and optional `version` |
| validation | Evaluation `method`, `split_unit` and `split_id` |
| parameters | Analysis arguments. Keep nested objects, arrays, booleans, numbers and null. Omit secrets and local paths |
| clip_s, condition_names | Clip duration in seconds and ordered condition names |
| run_id, layer | Clustering run and layer in the behavior table. Omit both for a predictor without cluster inputs |
| parameter_info | Optional array of `path, label, unit`. A path lists keys from `parameters`. Unit is optional. Show the original key path when no label is supplied |
| condition_ref, annotation_ref | Optional [versioned definitions](CONTEXT.md) used during analysis. Class labels and experimental conditions are independent |
| note | Limits or interpretation supplied by the analyst |
| files.cases | Sibling CSV filename, in place of `cases`. Same headers as the case fields. JSON-encode ranges, probability maps and non-classification outputs. Class IDs, fold and repeat are text in CSV. Use UTF-8. Leave unavailable cells empty. |

### Metrics

Each metric needs `id, name, split, value, unit, better, n, sample_unit`. Use a nonnegative integer for `n`, or null if unknown.
Use finite numbers, `lower`, `higher` or `none` for direction and `train`, `validation` or `test` for split.
Keep one row per `(id, split)`. Use `value: null` with `reason` if undefined.
Optional `baseline` has `name, value` for the same metric and sample. Optional `interval` has `low, high, level, method`. Use a fraction in (0,1] for `level`.
Never infer an interval, significance or baseline from the score alone.

### Cases

| Field | Meaning |
| --- | --- |
| case_id, split | Stable target ID and evaluation split. Preserve the same ID when varying the input window |
| fold, repeat | Optional resampling keys. Unique case key is `(case_id, split, fold, repeat)` |
| observed, predicted | Class IDs for classification, finite values in the target unit for regression. For other tasks use JSON values. Omit an unavailable observation and disable error scoring for it |
| probabilities | Optional class ID to probability map. All classes, values in [0,1], sum 1 within 0.001 |
| recording_id, entity_id | Link to the recording and subject. Required for subject-level replay |
| input_range_s, target_range_s | Optional `[start,end)` ranges in seconds from recording start. The fields in `parameters` are durations. The fields here are absolute clip times |
| condition_id | Optional member of the referenced condition set. Independent of `observed` |

For the example, `60 - 45 = 15` seconds. The Brier score is `((0.4 - 1)^2 + (0.1 - 0)^2) / 2 = 0.185`.
At gap 20, the first input would be `[30,40)` for the same target `[60,65)`.
For a forecast, highlight input, gap and target separately. Check the recorded gap against the time ranges.

### Display and comparison

- Reports can open without a target, method or evaluation plan. Direct score comparisons require a target, predictor name and complete split details.
- With metrics alone, show a score table. Labeled class pairs support a confusion matrix. Numeric pairs support observed versus predicted values and residuals. Other tasks use named metrics and case rows.
- Show stored scores with their original scope. Fit no model. Default to test cases. A case filter changes the visible subset only.
- Compare one declared dimension, such as `run_id` or `parameters.gap_s`. For a parameter series, plot its value on X and the chosen metric with units on Y. Match dataset, question, target, units, class meanings, split plan, definitions and other settings. List all differences before enabling a comparison.
- A direct score difference needs matching test metric IDs, units, directions, sample units and one counted target per test case. Other reports remain readable side by side. Changes in percent scores use percentage points.
- Match test cases by the case key, recording, subject, target range and observed value. The input range can shift in a gap sweep. Report overlap and exclusions. Pairwise scores require the same test cases. Without evidence of matching, keep separate report summaries.
- A `gap_s` comparison requires input and target ranges and equal input lengths. Gaps and durations must match the arguments. Time ranges use clip seconds.
- Missing media disables replay only. Missing case keys disable paired comparisons. Reject ambiguous IDs, invalid ranges and invalid class references. Show the field and row in the error.

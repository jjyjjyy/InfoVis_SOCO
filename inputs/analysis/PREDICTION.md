# Prediction results

Save one result per file in `analyses/`. Open it in **Analysis > Prediction results**.
Train and score the model outside behaviall. Filters only change the visible cases.

## Working example

Use the [sample observations](../INPUTS.md#behavior) with this [schema 1](INPUTS.md#classification) file.

<details>
<summary>analyses/activity.json</summary>

```json
{
  "schema":1, "type":"classification", "analysis_id":"activity-x-01",
  "title":"Activity", "run_id":"model-x", "layer":"individual",
  "conditions":[{"id":"quiet","name":"Quiet"},{"id":"active","name":"Active"}],
  "clips":[
    {"clip_id":"t0","recording_id":"rec01","entity_id":"mouse1","start_s":0,"end_s":1,
     "split":"test","condition":"quiet","predicted":"quiet","probability_B":0.1},
    {"clip_id":"t1","recording_id":"rec01","entity_id":"mouse1","start_s":1,"end_s":2,
     "split":"test","condition":"active","predicted":"active","probability_B":0.8}
  ]
}
```

</details>

## Schema 2

Set `type` to `prediction` for classification, regression or custom scores.

| Required field | Value |
| --- | --- |
| analysis_id, title | Unique result ID and display name |
| dataset_id, question_id | Shared IDs for comparable runs |
| task | Kind and ordered classes for classification. Use a unit for regression. |
| metrics or cases | At least one nonempty list |

This synthetic forecast uses 10 seconds of input. The target starts 15 seconds later.

```json
{
  "schema":2, "type":"prediction", "analysis_id":"onset-x-gap15-r1",
  "title":"Movement onset", "question_id":"onset-forecast", "dataset_id":"demo-session-v1",
  "run_id":"model-x", "layer":"individual",
  "task":{
    "kind":"classification", "target":"Movement onset",
    "classes":[{"id":"no","name":"No onset"},{"id":"yes","name":"Onset"}],
    "positive_class":"yes"
  },
  "predictor":{"name":"Logistic regression"},
  "validation":{"method":"Held-out recordings","split_unit":"recording","split_id":"holdout-1"},
  "parameters":{"input_duration_s":10,"gap_s":15,"target_duration_s":5,"fit":{"C":1}},
  "parameter_info":[{"path":["gap_s"],"label":"Gap","unit":"s"}],
  "metrics":[{
    "id":"brier","name":"Brier score","split":"test","value":0.185,
    "unit":"score","better":"lower","n":2,"sample_unit":"target window"
  }],
  "cases":[
    {"case_id":"w01","split":"test","recording_id":"rec01","entity_id":"mouse1",
     "input_range_s":[35,45],"target_range_s":[60,65],
     "observed":"yes","predicted":"no","probabilities":{"no":0.6,"yes":0.4}},
    {"case_id":"w02","split":"test","recording_id":"rec01","entity_id":"mouse1",
     "input_range_s":[95,105],"target_range_s":[120,125],
     "observed":"no","predicted":"no","probabilities":{"no":0.9,"yes":0.1}}
  ]
}
```

### Cases and scores

- Use one case per `case_id, split, fold, repeat`. The last two fields are optional.
- Use clip seconds for replay ranges. Include the start and exclude the end.
- Use class IDs or numeric targets. Omit `observed` when unknown.
- A separate CSV can replace `cases`. Set `"files":{"cases":"cases.csv"}`. Encode ranges and maps as JSON.
- Each metric needs the fields shown above. Set `better` to `lower`, `higher` or `none`.
- Use `value: null` with a `reason` for missing scores.
- A `baseline` needs `name, value`. An `interval` needs `low, high, level, method`.

### Three to five classes

List IDs in `conditions` for schema 1 or `task.classes` for schema 2.
Include every class in `probabilities`. Values must sum to 1.
Omit binary fields such as `positive_class` and `probability_B`.

`"probabilities":{"pre":0.05,"during":0.70,"post":0.25}`

Use `condition_id` for a separate [experimental condition](CONTEXT.md).

### Summary only

Without cases, the viewer shows scores and settings.

<details>
<summary>Regression example with synthetic data</summary>

```json
{
  "schema":2, "type":"prediction", "analysis_id":"speed-r1",
  "title":"Next-second speed", "question_id":"speed-forecast", "dataset_id":"demo-session-v1",
  "task":{"kind":"regression","target":"Mean speed","unit":"cm/s"},
  "parameters":{"gap_s":0,"preprocessing":{"standardize":false,"smoothing":null}},
  "metrics":[{
    "id":"mae","name":"Mean absolute error","split":"test","value":1.4,
    "unit":"cm/s","better":"lower","n":120,"sample_unit":"target window"
  }]
}
```

</details>

## Analysis details

The first rows show ID, layer, clip duration and condition names.
Use `parameters` for nested settings. Omit local paths and credentials.
Include `run_id` and `layer` together for cluster inputs.

## Compare runs

Change one setting. Match the dataset, question, target, test cases, split plan and metric units.
Keep the same case IDs and target times when changing `gap_s`.
For a 20-second gap, the first input becomes `[30,40)`. Its target stays `[60,65)`.

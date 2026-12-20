# Analysis context

[Condition comparison](INPUTS.md) reads `analysis_context`. It also accepts [questions](INPUTS.md#research-questions). [Quick analysis](INPUTS.md#quick-analysis) can copy two conditions into its local label plan.

## Project definitions

Optional `analysis_context` in `project.json`. Each definition is identified by `(id, revision)` within a project.
The example assumes two 600 s recordings. Each condition contains intervals from both recordings.

```json
{
  "analysis_context": {
    "condition_sets": [{
      "id": "phase",
      "revision": 1,
      "conditions": [
        {"id":"early","name":"Early exploration","members":[
          {"recording_id":"rec01","start_s":0,"end_s":120,"group_id":"animal1"},
          {"recording_id":"rec02","start_s":0,"end_s":120,"group_id":"animal2"}
        ]},
        {"id":"late","name":"Late exploration","members":[
          {"recording_id":"rec01","start_s":480,"end_s":600,"group_id":"animal1"},
          {"recording_id":"rec02","start_s":480,"end_s":600,"group_id":"animal2"}
        ]}
      ]
    }],
    "annotations": [{
      "id": "low-movement",
      "revision": 2,
      "name": "Low movement",
      "layer": "individual",
      "criterion": "Lowest mean speed within each run",
      "mappings": [
        {"run_id":"model-x","states":["rest"],"confidence":"Reviewed"},
        {"run_id":"model-y","states":["07"],"confidence":"Tentative"}
      ]
    }],
    "questions": [{
      "question_id": "phase-movement",
      "title": "Does low movement increase late in the recording?",
      "condition_ref": {"id":"phase","revision":1},
      "annotation_ref": {"id":"low-movement","revision":2},
      "measure": "time_share",
      "aggregation": "paired_group_mean",
      "contrast": ["early","late"]
    }]
  }
}
```

| Field | Rule |
| --- | --- |
| condition_sets, annotations | Arrays with unique `id, revision` pairs. Revisions start at 1. A condition set can have a display `name` |
| conditions | Two or more named conditions with distinct IDs. Each contains one or more members |
| questions | Unique `question_id`, `title` and both versioned references |
| measure | `time_share`, `bout_rate` (per observed minute), `mean_duration` (seconds per bout) |
| members | `recording_id` required. Omit both time fields for a full recording. Use both `layer, entity_id` to restrict a subject. Times are clip seconds, start inclusive, end exclusive |
| group_id | Experimental unit assigned by the analyst. Reuse across repeated measures of that unit only. Never infer identity from a slot number |
| feature | Optional measurement column ID, e.g. `speed`. CSV includes means across observed and mapped states. |
| criterion | Optional text defining which states count as the behavior. The picker shows mapped states if omitted |
| annotations | One layer per behavior. One state list per clustering run. No mapping means undefined for that run |
| contrast | Ordered condition IDs. Change is second minus first. With two conditions, the default follows their file order. With three or more, omission displays all conditions |
| aggregation | `unit_mean` equal weights, `paired_group_mean` complete units across all conditions, `pooled_time` descriptive only |

The test unit is `group_id`, or `recording_id` if all group IDs are absent. Provide IDs for all members or none. [Pairwise tests](../../README.md#pairwise-tests) use the same units as the chart. Selecting a contrast does not change the sample or the Holm family.

CSV exports include pooled statistics, `n_units`, `display_value` and `weighting`. Contrast fields are `from_value`, `to_value` and `change`. Time shares are fractions. Tests CSV uses percentage points for differences in time shares.

Merge duplicate intervals within a condition for the same track. Flag conflicting overlap across mutually exclusive conditions.
Report exclusions, valid duration and group count. Save edits as new revisions. Keep prior definitions while referenced by a result or comment.
A [prediction](PREDICTION.md#schema-2) may reference either definition or neither.

## Comment target

Fields added to the generated `anchor` in a [project memo](../INPUTS.md#memosmemosjson). Keep the exported panel, label, serialized target and view settings.
The example points to the saved Brier score. For a single prediction use `case_id, split, fold, repeat` instead of `metric_id` as applicable.

```json
{
  "kind": "analysis_result",
  "analysis_id": "onset-x-gap15-r1",
  "metric_id": "brier",
  "split": "test"
}
```

Use the project ID from the memo file. Retain the selected report IDs and view settings in the thread.
For an exploratory result, save its question, condition and annotation revisions, run IDs, measure and aggregation with the result.
If a referenced result is missing, retain the comment with an unavailable target. Do not move it to a newer result.

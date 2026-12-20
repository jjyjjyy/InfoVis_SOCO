# Conditions and behavior labels

Add `analysis_context` to [project.json](../INPUTS.md#projectjson).
The example pairs the first and last two minutes of two recordings.

<details>
<summary>Example analysis_context</summary>

```json
{
  "analysis_context": {
    "condition_sets": [{
      "id": "phase",
      "revision": 1,
      "conditions": [
        {"id":"early","name":"Early","members":[
          {"recording_id":"rec01","start_s":0,"end_s":120,"group_id":"animal1"},
          {"recording_id":"rec02","start_s":0,"end_s":120,"group_id":"animal2"}
        ]},
        {"id":"late","name":"Late","members":[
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
      "title": "Does low movement increase?",
      "condition_ref": {"id":"phase","revision":1},
      "annotation_ref": {"id":"low-movement","revision":2},
      "measure": "time_share",
      "aggregation": "paired_group_mean",
      "contrast": ["early","late"]
    }]
  }
}
```

</details>

## Definitions

- Give each condition a unique ID, a name and at least one member.
- Set both times for an interval. Omit both for a whole recording. Use `layer` and `entity_id` together for one subject.
- Map each behavior to one layer. List its states by run. Keep old revisions when you edit a definition.
- Choose `time_share`, `bout_rate` (per minute) or `mean_duration` (seconds).
- A contrast subtracts the first condition from the second. Omit it to show all conditions.

## Pairwise tests

Set `group_id` for every member or none. Without IDs, each recording counts as one unit.
Reuse an ID only for repeated observations of the same unit.

| Aggregation | Sample |
| --- | --- |
| unit_mean | Each unit has equal weight |
| paired_group_mean | Units measured in every condition |
| pooled_time | All observed time. No test. |

Matching IDs use paired sign flips. Separate groups use label permutations.
For partial overlap, choose **Paired units**. Use at least two pairs or two units per group.
The test assumes labels can be swapped if conditions have no effect.
It uses the absolute difference in unit means.
Above 65,536 possible assignments, it samples 9,999 with seed 1729.

The matrix shows row minus column. Time shares differ in percentage points.
Holm correction covers all condition pairs and methods for one question and measure.
Filters preserve the sample and correction. **Tests CSV** exports raw and adjusted p-values.

## Comment target

A [memo](../INPUTS.md#workspace) can point to a saved metric.
For a case, use `case_id` and its split, fold and repeat.

```json
{
  "kind": "analysis_result",
  "analysis_id": "onset-x-gap15-r1",
  "metric_id": "brier",
  "split": "test"
}
```

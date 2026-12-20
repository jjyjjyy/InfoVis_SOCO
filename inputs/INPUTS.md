# Project files

Choose the project directory in **Open project**. Extract ZIPs first.

```text
experiment/
  project.json
  behavior/run.csv
  analyses/speed.json
  videos/rec01.webm
  pose/rec01.csv
  labels/labels.csv
  workspace/layouts.json
  workspace/sessions.json
  workspace/memos.json
  workspace/modules.json
```

## project.json

```json
{
  "format": "behaviall",
  "version": 1,
  "name": "Experiment 1",
  "files": [
    {"type":"behavior","path":"behavior/run.csv"},
    {"type":"analysis","path":"analyses/speed.json"},
    {"type":"video","path":"videos/rec01.webm","recording_id":"rec01"},
    {"type":"pose","path":"pose/rec01.csv","recording_id":"rec01"},
    {"type":"labels","path":"labels/labels.csv"}
  ],
  "units": {"speed":"cm/s","turn_rate":"deg/s"}
}
```

- Relative paths only. An empty project has `"files":[]`.
- One or more behavior tables to open the workspace. Units are optional.
- Join on `recording_id`. Times in seconds from the start of each clip.
- The app creates `project_id` and `workspace` on save. Omit both for new imports.
- Optional [analysis_context](analysis/CONTEXT.md) for named condition sets, reusable behavior definitions and questions.
- Optional top-level `questions` array for [cluster annotations](analysis/INPUTS.md#research-questions).

| type | Content | Limit |
| --- | --- | --- |
| behavior | [Observations](#behavior) | Multiple recordings and models |
| video | [Video](clusters/INPUTS.md) | One per recording |
| pose | [Skeleton](clusters/INPUTS.md) | One CSV per recording |
| labels | [Conditions](analysis/INPUTS.md#labelscsv) | One per project |
| analysis | [Saved result](analysis/INPUTS.md) | One JSON per result. List linked CSVs in the result only. |

## workspace

App-generated fields in `project.json`

```text
{
  "project_id": "1a9cda19e9fd4cc78465b43b353863f7",
  "workspace": {
    "layouts": "workspace/layouts.json",
    "sessions": "workspace/sessions.json",
    "memos": "workspace/memos.json",
    "modules": "workspace/modules.json"
  }
}
```

Each file has `version: 1` and the same 32-digit lowercase hex `project_id`. Limit 32 MB per file. Exclude these paths from `files`.

| File | `format` | Payload |
| --- | --- | --- |
| layouts.json | `behaviall.layouts` | `layouts` with `views`, `saved` and optional `current`, `dataset`, `tools` |
| sessions.json | `behaviall.sessions` | `entries` from Session |
| memos.json | `behaviall.memos` | `threads` from Memos |
| modules.json | `behaviall.modules` | `versions` mapping dashboard IDs to catalog versions |

```json
{
  "format": "behaviall.memos",
  "version": 1,
  "project_id": "1a9cda19e9fd4cc78465b43b353863f7",
  "threads": []
}
```

`threads[]` contains `id, view, anchor, comments, resolved, created, updated`. Earlier projects with `"memos":"memos/memos.json"` migrate on save.

## Add video / Add data

Name the video after the recording or select its recording ID. CSV headers identify each table. For JSON, embed rows or reference a CSV.

```json
{
  "type": "pose",
  "recording_id": "rec01",
  "rows": [
    {"clip_s":0,"member_id":"mouse1","keypoint":"nose","x":0.3,"y":0.4},
    {"clip_s":0.1,"member_id":"mouse1","keypoint":"nose","x":0.4,"y":0.5}
  ]
}
```

Select both files together to map custom columns with `columns` (standard name to source name).

`model.json`

```json
{
  "type": "behavior",
  "file": "model.csv",
  "recording_id": "rec01",
  "columns": {"entity_id":"animal","state_id":"cluster"}
}
```

`model.csv`

```csv
animal,layer,start_s,end_s,run_id,cluster
mouse1,individual,0,1,model-x,rest
```

## Behavior

UTF-8 CSV. First seven fields required. Standard CSV and JSON files up to 64 MiB each. Skeleton CSVs are read in chunks.

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed,turn_rate
rec01,mouse1,individual,0,1,model-x,rest,1.2,5
rec01,mouse1,individual,1,2,model-x,walk,8.4,12
rec01,mouse1,individual,2,3,model-x,walk,7.6,14
rec01,mouse1,individual,0,1,model-y,07,1.2,5
rec01,mouse1,individual,1,2,model-y,03,8.4,12
rec01,mouse1,individual,2,3,model-y,07,7.6,14
```

| Column | Value |
| --- | --- |
| recording_id | Recording key |
| entity_id | Subject within recording and layer |
| layer | individual / pair / group |
| start_s, end_s | Clip seconds, start inclusive and end exclusive |
| run_id | Model run key |
| state_id | String. Blank assignments excluded. |
| origin_s | Optional clip offset in source seconds, default 0 |
| tsne_x, tsne_y | Optional [shared t-SNE coordinates](clusters/INPUTS.md#t-sne) per observation |
| Other columns | Numeric measurements. Leave missing values blank. |

Window lengths may vary. No overlap within a recording, entity, layer and run. Measurements for the same observation must agree across runs. Use `embedding_x` and `embedding_y` for model-specific coordinates.

## Folder without project.json

```text
experiment/
  observations.csv
  analyses/speed.json
  videos/rec01.webm
  pose/rec01.csv
  labels.csv
  media.csv
```

Only `observations.csv` is required. Results can use subfolders of `analyses/`. Recording `batch/rec01` matches `videos/batch/rec01.webm` or a unique `videos/rec01.webm`. Pose files use the same rule.

## media.csv

Optional relative paths. Blank fields use name matching.

```csv
recording_id,video,pose
rec01,camera/a.mp4,tracks/a.csv
```

## Map behavior columns

**Add data > Map behavior columns** accepts long tables or one state column per model. Set a fixed model or layer if missing. For wide tables, choose **One column per model** and mark assignments as **State / model**.

```csv
recording_id,entity_id,start_s,end_s,model-x,model-y
rec01,mouse1,0,1,rest,07
rec01,mouse1,1,2,walk,03
```

Time units: clip seconds, source seconds or frames. For frames, set FPS, first frame and end-frame inclusion.

[Results](clusters/INPUTS.md) | [Information](information/INPUTS.md) | [Relationships](relationships/INPUTS.md) | [Analysis](analysis/INPUTS.md)

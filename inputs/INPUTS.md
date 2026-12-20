# Project files

Open a folder with `observations.csv` or [project.json](#projectjson).
Extract ZIPs first. Use UTF-8 and relative paths.

## Behavior

Save as `observations.csv`. The first seven columns are required.

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed,turn_rate
rec01,mouse1,individual,0,1,model-x,rest,1.2,5
rec01,mouse1,individual,1,2,model-x,walk,8.4,12
rec01,mouse1,individual,2,3,model-x,walk,7.6,14
rec01,mouse1,individual,0,1,model-y,07,1.2,5
rec01,mouse1,individual,1,2,model-y,03,8.4,12
rec01,mouse1,individual,2,3,model-y,07,7.6,14
```

- One row per recording, subject, layer, interval and model.
- Use `individual`, `pair` or `group`. State IDs belong to one run and layer.
- Use clip seconds. Include the start and exclude the end. Windows cannot overlap within a run for the same subject and layer.
- Leave missing numbers blank. Rows without a state are skipped.
- Use the same measurements across models. Model coordinates may differ.
- Optional `origin_s` gives the clip start in the source video.

[Replay](clusters/INPUTS.md) | [Measurements](information/INPUTS.md) | [Transitions](relationships/INPUTS.md) | [Analysis](analysis/INPUTS.md)

## project.json

Use this file for custom paths or multiple tables. List only files you have.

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

Optional files include one video and one pose file per recording.
You can also add one label file per project.
List each report once. Put linked CSV names in the report.
Add [analysis_context](analysis/CONTEXT.md) for conditions and annotations.

## Folder without project.json

Only `observations.csv` is required.

<details>
<summary>Optional files and media paths</summary>

```text
experiment/
  observations.csv
  analyses/speed.json
  videos/rec01.webm
  pose/rec01.csv
  labels.csv
  media.csv
```

Match video and pose names to `recording_id`. Use `media.csv` for other names.

```csv
recording_id,video,pose
rec01,camera/a.mp4,tracks/a.csv
```

</details>

## Add data

Standard tables have a 64 MiB limit. Pose CSVs load in chunks.
Use **Map behavior columns** for custom headers.

<details>
<summary>One column per model</summary>

```csv
recording_id,entity_id,start_s,end_s,model-x,model-y
rec01,mouse1,0,1,rest,07
rec01,mouse1,1,2,walk,03
```

For frames, set FPS, the first frame and whether the last frame counts.

</details>

## Workspace

Save the whole folder. The app writes `project_id` and `workspace` in `project.json`.
Keep `workspace/` out of the input file list.

| File | Contents |
| --- | --- |
| layouts.json | Panels and current view |
| sessions.json | Saved views |
| memos.json | Chart comments |
| modules.json | Active dashboard versions |

Each file shares the project ID. The limit is 32 MB per file.
**Make a copy** creates a new ID. Renaming a folder keeps its ID.

<details>
<summary>workspace/memos.json</summary>

```json
{
  "format": "behaviall.memos",
  "version": 1,
  "project_id": "1a9cda19e9fd4cc78465b43b353863f7",
  "threads": []
}
```

</details>

## Other input formats

<details>
<summary>Pose rows in JSON</summary>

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

</details>

<details>
<summary>Custom column names</summary>

Select `model.json` and `model.csv` together.

```json
{
  "type": "behavior",
  "file": "model.csv",
  "recording_id": "rec01",
  "columns": {"entity_id":"animal","state_id":"cluster"}
}
```

```csv
animal,layer,start_s,end_s,run_id,cluster
mouse1,individual,0,1,model-x,rest
```

</details>

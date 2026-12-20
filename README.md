# behaviall

Compare how clustering models label the same behavior. Replay the moments where they disagree.

Download and extract the repository. Open [index.html](index.html) in a browser. No server needed.

- **Open example** loads [two 10-minute recordings](OFT.md) and four models. Replay the skeletons or use **Link video**.
- **Open project** reads a folder with [observations.csv or project.json](inputs/INPUTS.md).
- **Start with empty folder** lets you add data and video separately.

| Tab | Try this |
| --- | --- |
| [Cluster results & replay](inputs/clusters/INPUTS.md) | Select points. Compare labels for the same time window. |
| [Cluster information](inputs/information/INPUTS.md) | Compare the selection with the full distribution in gray. |
| [Cluster relationships](inputs/relationships/INPUTS.md) | Click a transition to replay it. |
| [Analysis](inputs/analysis/INPUTS.md) | Compare conditions or inspect [saved predictions](inputs/analysis/PREDICTION.md). |

Each observation covers one subject, pair or group for one interval.
[Statistical tests](inputs/analysis/CONTEXT.md#pairwise-tests) use experimental units (`group_id`). The default unit is a recording.

Use **Project > Manage files** to save your data, layout, sessions and memos.
Choose **Save to folder** or **Download ZIP**. Extract the ZIP before reopening it.

[Modules and builds](MODULES.md)

# behaviall

Compare behavior labels from multiple clustering methods on the same recordings.

Open [index.html](index.html) in the extracted repository. No server or build is required.

| Start | Input |
| --- | --- |
| Open example | [Two 10-minute clips](OFT.md), four models, three questions and twelve reports |
| Open project | A folder with `project.json` or `observations.csv` |
| Start with empty folder | Add data and video separately |

The example plays skeletons without video. For camera playback, put `clip-a.webm` and `clip-b.webm` in `local-clips/` or use **Link video**.

## Bring your own results

[Project format](inputs/INPUTS.md) | [Condition definitions](inputs/analysis/CONTEXT.md) | [Prediction results](inputs/analysis/PREDICTION.md)

```csv
recording_id,entity_id,layer,start_s,end_s,run_id,state_id,speed
rec01,mouse1,individual,0,1,model-x,rest,0.1
rec01,mouse1,individual,1,2,model-x,walk,1.2
rec01,mouse1,individual,0,1,model-y,S03,0.1
rec01,mouse1,individual,1,2,model-y,S03,1.2
```

Times are seconds from the recording start. An observation covers `[start_s, end_s)` for one subject, pair or group. Compare models matches these keys exactly. State IDs belong to one model and layer. Compare layers matches recording and time.

| View | Data | Selection |
| --- | --- | --- |
| Cluster results & replay | [Labels and media](inputs/clusters/INPUTS.md) | A state or lasso selects intervals in both models and the player. |
| Cluster information | [Measurements](inputs/information/INPUTS.md) | Linked charts summarize the selected windows against the full distribution in gray. Esc clears the selection. |
| Cluster relationships | [State sequences](inputs/relationships/INPUTS.md) | Rows show outgoing transitions. Choosing a cell locates the corresponding clips in each model. |
| Analysis | [Reports](inputs/analysis/INPUTS.md) | Open a saved result by title. Install its dashboard on first use. |

## Cluster coordinates

Switch **Measurements** to **t-SNE** below the scatterplot. A point keeps its recording, subject and time when the view changes. Compare models recolors the same map. Compare layers uses a separate map for each layer. A duplicate panel can use its own projection.

The example includes the coordinates. External projects can supply [tsne_x and tsne_y](inputs/clusters/INPUTS.md#t-sne). The browser reads them locally.

## Analysis

- **Condition comparison** opens a research question. The first table compares methods using shared observation time or complete paired units. **Recording statistics** covers the full scope of each condition. Pick a time bin or condition bar to seek in the shared player. Edit state assignments in **Annotate clusters** or **Revise**.
- **Saved reports** shows estimates supplied by the analyst. For a [comparison across methods](inputs/analysis/INPUTS.md#comparison), use the same question and effect IDs. The estimates and adjusted p-values in a report stay fixed when annotations change.
- **Prediction results** shows the saved evaluation split and test cases. Clip filters leave scores unchanged. Comparing two runs requires matching targets and evaluation units.
- **Analysis details** lists the result ID, layer, clip duration and condition names first, then the settings and other fields saved by the analyst.
- **Quick analysis** computes a local contrast. **Signal analysis** is a placeholder.

Models share observations. The example tests clips from two recordings. [Measures and validation](OFT.md#saved-analyses)

### Pairwise tests

The comparison table pools time or averages complete paired units. The test table always gives each unit equal weight. Differences are second minus first, in percentage points for time share.

Set `group_id` to the independent experimental unit. If no IDs are supplied, the viewer treats recordings as independent. Set IDs before interpreting results if multiple recordings come from the same subject or group.

- Matching IDs use paired sign flips. Disjoint IDs use independent label permutations. For partial overlap, choose **Paired units** to restrict the test to complete pairs.
- Tests require exchangeable labels under the null and at least two complete pairs or two units per independent sample. The two-sided statistic is the absolute difference of unit means. Tests enumerate up to 65,536 assignments. Larger tests sample 9,999 assignments with seed 1729 and use (extremes + 1) / 10,000.
- Holm correction covers every condition pair and mapped method for the current question and measure. Filtering the display keeps the full family. Stars mark adjusted p below .05, .01 and .001. Filter by **Holm p < .05** to show significant rows. **Tests CSV** exports visible rows with sample counts, exclusions, differences and both p-values.

Use saved reports for prespecified tests, covariates, nested designs or corrections across questions. The viewer displays their `p_adj` as supplied.

## Save a project

Use **Project > Manage files** to save the current tab, panel layouts, saved Session views, chart memos and annotations with the data.

- **Save to folder** writes to the original folder or an empty one. **Download ZIP** creates a portable snapshot.
- On another computer, use **Open project** on the full folder or the extracted ZIP. Keep the [workspace files](inputs/INPUTS.md#workspace) together.
- **Make a copy** assigns a new project ID. Save the copy to an empty folder or ZIP. Renaming a folder keeps its ID.

Browser drafts are local. Reopen the saved folder to use its version, or choose **Restore layout and Session from this browser**. Memo drafts appear in **Memos**.

## GitHub Pages

Publish the root of `release/web` with `.nojekyll`. Run `node tools/release.cjs` in the Git checkout to check the committed files, page assets and documentation links.

[Modules and builds](MODULES.md) | [Dependencies](DEPENDENCIES.md)

# Modules and builds

## Source map

| Directory | Responsibility |
| --- | --- |
| `src/` | Plot rendering, selection, layout, replay and session state |
| `src/study/` | Project import, file management and saved-result views |
| `packages/data/` | Tables, media, manifests, validation and shared statistics |
| `packages/core/` | Dashboard catalog, installs, tools and chart memos |
| `packages/sdk/` | Selection, time, data and export APIs |
| `modules/` | Built-in views and optional dashboards |
| `tools/` | Offline example preparation, builds and local preview |
| `registry/` | Generated catalog, versioned modules and offline copies |
| `data/clips/` | Example observations, pose tracks and saved analyses |
| `data/db/clips/` | Parquet tables for optional SQL checks |

## Extend a view

| Kind | Manifest | Entry point |
| --- | --- | --- |
| Built-in tool | `type: "tool"`, `owner` | [State profile](modules/profile/index.js) or [Transitions](modules/transitions/index.js) |
| Saved report | `type: "dashboard"`, `result_type` | [Condition comparison](modules/conditions/index.js) or [Prediction results](modules/video/index.js) |
| Local calculation | `type: "dashboard"` | [Quick analysis](modules/quick/index.js) |
| Placeholder | `placeholder: true` | Notice only, no data or player |

## Start a saved-result dashboard

```sh
node tools/new-dashboard.cjs cue-response
node tools/build.cjs --registry
```

- Source in `modules/cue-response/`. Test project in `outputs/dashboard-examples/cue-response/`.
- [Manifest](templates/dashboard/module.json) `result_type` must match the renderer's `resultType`. Use a new type for incompatible schemas.
- [Renderer](templates/dashboard/index.js) calls `present({summary})`. The callback receives `(panel, {result, schema, h, fmt, pct, replay, signal})`. Use `h` for HTML escaping, `replay(clip_id, true)` for playback and `signal` for cleanup. `present({})` shows the table alone.
- The host provides the picker, pagination, replay and exports. The catalog must include the dashboard before the [result JSON](templates/dashboard/example.json) can load.

## Package a dashboard

1. Add a directory under `modules/`. Use matching versions in `package.json` and `module.json`. Set `type` to `dashboard` and specify the data requirements and research question.
2. Export `render(host, ctx)` as part of the default object. The builder concatenates `analysis.js`, `chart.js` and `index.js` when present. An explicit `sources` list overrides that order. The `shared` list accepts `predict` and `exchange`.
3. For interactive calculations, read observations with `ctx.data.query()`. Use `ctx.selection.set(ids, label, edges)` to highlight windows, `ctx.time.seek(id)` for replay and `ctx.session.save(settings)` for small settings.
4. Bump the version before changing a published package. Run the following from the repository root.

```sh
node tools/build.cjs --registry
```

The builder generates the catalog, SHA-256 digests, offline bundle and built-in views. Preserve existing versioned files. The `soco.` package prefix and storage keys keep existing installs and sessions readable.

## Installation

The browser stores installations locally. On startup, enabled versions below `minimum_version` update from the catalog. Projects list active dashboard versions in `workspace/modules.json`. Opening a project loads matching catalog versions for that workspace. Unavailable versions appear under Project.

`registry/offline.js` serves both local files and static sites. On HTTP(S) the fallback is `registry/packages/`. Module ZIPs require a matching version and SHA-256 digest. Project ZIPs contain data and workspace JSON. Dashboard code comes from the app catalog.

## Rebuild example outputs

```sh
node tools/example-results.cjs
```

This writes individual JSON files and bundles the reports and `questions.js` annotations into `data/clips/analyses.js`. Run it after editing the example questions. The launcher can still open a project or the cluster views if that bundle is missing. The [example notes](OFT.md) describe the sample and validation split. The site can read external results without the training data.

**Check profile** verifies membership, counts and means against the selected observations in the static site. The optional developer check uses DuckDB and can load its Parquet extension from `extensions.duckdb.org`. To run that check, use `npm ci`, `npm run build` and `python -B tools/serve.py` at the repository root, then open `http://127.0.0.1:8786/`. To regenerate Parquet tables, install `requirements-db.txt` and run `python -B tools/db.py clips`. See [dependencies](#dependencies).

## Dependencies

The static site uses browser APIs and the files in this repository. It needs no package install. The optional SQL build and offline preparation tools use the following dependencies.

| Tool | Version | Use | License |
| --- | --- | --- | --- |
| @duckdb/duckdb-wasm | 1.29.0 | Browser SQL, worker and WebAssembly | MIT |
| apache-arrow | 17.0.0 | Columnar results | Apache-2.0 |
| flatbuffers | 24.12.23 | Arrow metadata | Apache-2.0 |
| tslib | 2.9.1 | TypeScript helpers | 0BSD |
| esbuild | 0.25.10 | Bundle the SQL entry point | MIT |
| Python duckdb | 1.3.2 | Write and check Parquet tables | MIT |

[package.json](package.json) and [package-lock.json](package-lock.json) define the Node.js build. [tools/build.cjs](tools/build.cjs) copies the worker and WASM and writes `data/engine/NOTICES.txt`. Keep that file with any built engine. It includes the [DuckDB-Wasm license](packages/data/duckdb-wasm.LICENSE) and notices for Arrow, FlatBuffers, tslib, @swc/helpers and json-bignum.

Offline preparation uses NumPy, pandas, SciPy, scikit-learn, Numba, PyTorch, OpenCV and FFmpeg. The preview server uses the Python standard library.

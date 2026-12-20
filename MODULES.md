# Modules and builds

Open [index.html](index.html) directly. Build only when changing modules or data.

| Path | Contents |
| --- | --- |
| `src/`, `src/study/` | Charts, replay, projects and reports |
| `packages/data/` | Data readers and statistics |
| `packages/core/`, `packages/sdk/` | Installs, memos and module APIs |
| `modules/`, `registry/` | Module source and generated packages |
| `data/clips/`, `data/db/clips/` | [Example](OFT.md) and optional Parquet tables |

## Add a dashboard

```sh
node tools/new-dashboard.cjs cue-response
node tools/build.cjs --registry
```

Edit `modules/cue-response/`. Open `outputs/dashboard-examples/cue-response/` to test it.

- Match `result_type` in the [manifest](templates/dashboard/module.json) to `type` in the [result](templates/dashboard/example.json).
- Set the same `resultType` in the [renderer](templates/dashboard/index.js). Use `present({})` for a table.
- Match the versions in `module.json` and `package.json`. Bump both before each release.
- Run `node tools/build.cjs --registry` after edits. Keep published packages and `soco.` IDs intact.

The browser installs dashboards from the catalog. Projects store versions in `workspace/modules.json`.
ZIP imports must match the catalog version and SHA-256 hash.

## Build and publish

| Task | Command |
| --- | --- |
| Rebuild [reports](data/clips/analyses.js) after editing questions | `node tools/example-results.cjs` |
| Rebuild [t-SNE](data/clips/tsne.js) | `python tools/tsne.py --example` |
| Check staged files | `node tools/release.cjs --staged` |
| Update local `release/web` after commit | `node tools/release.cjs --snapshot` |

For GitHub Pages, publish the root of the release branch. Keep `.nojekyll`.

## Dependencies

The optional SQL check uses [Node.js packages](package.json).
Run `npm ci`, then `npm run build`. Start `python -B tools/serve.py`.
Open [localhost](http://127.0.0.1:8786/). DuckDB may fetch its Parquet extension.

To rebuild tables, install [DuckDB](requirements-db.txt). Run `python -B tools/db.py clips`.

| Package | Version | License |
| --- | --- | --- |
| [DuckDB-Wasm](packages/data/duckdb-wasm.LICENSE) | 1.29.0 | MIT |
| apache-arrow | 17.0.0 | Apache-2.0 |
| flatbuffers | 24.12.23 | Apache-2.0 |
| tslib | 2.9.1 | 0BSD |
| esbuild | 0.25.10 | MIT |
| Python duckdb | 1.3.2 | MIT |

Keep `data/engine/NOTICES.txt` with the built engine.
[The build script](tools/build.cjs) includes third-party notices.

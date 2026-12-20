# External dependencies

The checked-in page reads two recorded clips from local JavaScript files. Its charts use SVG and browser APIs. Opening index.html does not install packages, download video, use a CDN or train a model.

## Optional browser SQL

The browser can independently recompute the state profile from the clip Parquet tables. This requires HTTP and a local build of data/engine. The unbuilt site uses the in-memory observations.

| Component | Version in this build | Role | License declared by the package |
| --- | --- | --- | --- |
| @duckdb/duckdb-wasm | 1.29.0 | In-browser SQL, Web Worker and WebAssembly | MIT |
| apache-arrow | 17.0.0 | Columnar query results | Apache-2.0 |
| flatbuffers | 24.12.23 | Arrow metadata serialization | Apache-2.0 |
| tslib | 2.9.1 | TypeScript runtime helpers | 0BSD |

The table lists npm packages contributing code to sql.js according to the esbuild output metadata. The DuckDB worker and WASM are copied from the same DuckDB-Wasm installation. These are upstream binaries, so the table is not a component-by-component inventory of the internals of the database engine.

- [package.json](package.json) lists the direct JavaScript dependencies. [package-lock.json](package-lock.json) pins their dependency tree. [tools/build.cjs](tools/build.cjs) produces the optional browser engine.
- [packages/data/duckdb-wasm.LICENSE](packages/data/duckdb-wasm.LICENSE) is the upstream license. Generated data/engine/NOTICES.txt also includes notices from Arrow, FlatBuffers, tslib, @swc/helpers and json-bignum. Retain the upstream notices if distributing a built engine.
- The local npm tree includes @swc/helpers 0.5.24 (Apache-2.0), json-bignum 0.0.3 (MIT), type declarations and command-line utilities. Installation alone does not mean that a dependency contributed code to the browser bundle.

## Local tools

- esbuild 0.25.10 and its platform binary (MIT) bundle the SQL entry point. Node.js also runs the module packager.
- Python duckdb 1.3.2 (MIT) creates Parquet files and checks database consistency. See [requirements-db.txt](requirements-db.txt).
- The offline preparation scripts use NumPy, pandas, SciPy, scikit-learn, Numba, PyTorch and OpenCV. Video conversion uses FFmpeg. The Python web server uses the standard library.
- PySide6 with Qt WebEngine is used for offscreen browser tests.

The local fallback install in outputs/module-deps, node_modules, generated data/engine files, original media and full-recording results are outside the published Git tree. Their local LICENSE files describe upstream software. They do not set the license of the project or of the recordings.

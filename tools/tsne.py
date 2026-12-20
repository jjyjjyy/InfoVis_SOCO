import argparse
import base64
import csv
import json
from pathlib import Path

import numpy as np
from sklearn.manifold import TSNE
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits


def project(values):
    x = np.asarray(values, dtype=np.float64)
    if len(x) < 4 or not np.isfinite(x).all() or not np.any(np.ptp(x, axis=0)):
        raise ValueError("Provide at least four complete observations with varying measurements.")
    perplexity = min(30, (len(x) - 1) / 3)
    model = TSNE(n_components=2, perplexity=perplexity, init="pca", random_state=42,
                 learning_rate="auto", max_iter=1000, n_jobs=1)
    with threadpool_limits(limits=1):
        points = model.fit_transform(StandardScaler().fit_transform(x))
    if not np.isfinite(points).all():
        raise ValueError("Non-finite t-SNE coordinates.")
    print(f"{len(x)} observations, perplexity {perplexity:g}, KL {model.kl_divergence_:.4f}")
    return points


def example():
    root = Path(__file__).resolve().parents[1] / "data" / "clips"
    data = json.loads((root / "index.js").read_text().removeprefix("window.SocoDataset="))
    result = {"id": data["id"], "layers": {}}
    for name, layer in data["layers"].items():
        values = np.frombuffer(base64.b64decode(layer["features"]), dtype="<f4").reshape(-1, 6)
        print(name, end=": ", flush=True)
        coords = project(values).astype("<f4")
        result["layers"][name] = base64.b64encode(coords.tobytes()).decode("ascii")
    (root / "tsne.js").write_text("window.BehaviallTSNE=" + json.dumps(result, separators=(",", ":")) + "\n",
                                   encoding="ascii")


def table(source, output, layer, features):
    with source.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        columns = list(reader.fieldnames or [])
    key = ["recording_id", "entity_id", "start_s", "end_s"]
    reserved = {*key, "layer", "state_id", "run_id", "embedding_x", "embedding_y", "tsne_x", "tsne_y"}
    if set(features) & reserved or len(set(features)) < 2 or len(set(features)) != len(features):
        raise ValueError("Choose at least two distinct measurement columns.")
    if not set(key + features + ["layer", "run_id", "state_id"]).issubset(columns):
        raise ValueError("Missing observation keys or requested measurements.")
    groups = {}
    for row in rows:
        if row["layer"] != layer or not row["state_id"]:
            continue
        identity = (row["recording_id"], row["entity_id"], float(row["start_s"]), float(row["end_s"]))
        groups.setdefault(identity, []).append(row)
    values = []
    for identity, items in groups.items():
        vector = []
        for field in features:
            present = {float(r[field]) for r in items if r[field].strip()}
            if len(present) != 1:
                raise ValueError(f"Missing or inconsistent {field} for {identity}")
            vector.append(present.pop())
        values.append(vector)
    coords = project(values)
    for items, (x, y) in zip(groups.values(), coords):
        for row in items:
            row.update(tsne_x=str(x), tsne_y=str(y))
    columns.extend(k for k in ("tsne_x", "tsne_y") if k not in columns)
    with output.open("x", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--example", action="store_true")
    parser.add_argument("source", type=Path, nargs="?")
    parser.add_argument("output", type=Path, nargs="?")
    parser.add_argument("--layer", choices=["individual", "pair", "group"])
    parser.add_argument("--features", nargs="+")
    args = parser.parse_args()
    if args.example:
        if args.source or args.output or args.layer or args.features:
            parser.error("--example takes no other arguments")
        example()
    elif args.source and args.output and args.layer and args.features:
        table(args.source, args.output, args.layer, args.features)
    else:
        parser.error("provide input and output paths, --layer and --features")


if __name__ == "__main__":
    main()

import argparse
import base64
import json
from pathlib import Path

from sources.oft import ROOT, DATA, configure, metadata


LAYERS = ("individual", "pair", "group")


def read_features(source, index, measures=None):
    import numpy as np
    from pose import load_pose, kinematics, relations
    from metrics import measure

    videos = metadata(source)
    features = [[] for _ in LAYERS]
    for saved in index["recordings"]:
        name = saved["name"]
        pose, info = load_pose(source, name, videos[name])
        if any(info[key] != saved[key] for key in ("sha256", "frames", "offset", "bbox")):
            raise ValueError(f"Recording differs from the published OFT data: {name}")
        ind, size = kinematics(pose)
        pair, group = relations(pose, size, ind)
        if measures is not None:
            measures.append(measure(pose, size, ind, pair, group))
        for part, values in zip(features, (ind, pair, group)):
            part.append(values["simple"])
        print("Verified", name, flush=True)
    return [np.concatenate(part) for part in features]


def extend(index, features):
    import numpy as np
    from gaussian import fit_layer

    records = index["recordings"]
    split = np.array([r["split"] for r in records])
    if [int((split == s).sum()) for s in ("train", "validation", "test")] != [5, 2, 2]:
        raise ValueError("Expected the original 5/2/2 OFT split")
    report = dict(methods=["ST-GCN", "Window summary", "Gaussian mixture", "Temporal HMM"],
                  recordings=[{k: r[k] for k in ("name", "split", "sha256")} for r in records], layers={})
    extra, params = {}, {}
    for layer, simple, slots in zip(LAYERS, features, (4, 6, 1), strict=True):
        saved = index["layers"][layer]
        original = np.frombuffer(base64.b64decode(saved["labels"]), dtype="u1").reshape(-1, 2)
        xy = np.frombuffer(base64.b64decode(saved["xy"]), dtype="<f4").reshape(-1, 2)
        if not np.array_equal(np.round(simple[:, :2], 4), xy):
            raise ValueError(f"Feature order differs for {layer}")
        with np.load(DATA / layer / "clusters.npz") as baseline:
            mean, sd = baseline["summary_mean"], baseline["summary_sd"]
            x = np.clip((simple-mean)/sd, -6, 6).astype("d")
            centers = baseline["summary_centers"]
            closest = np.argmin(((x[:, None] - centers)**2).sum(-1), axis=1)
            if not np.array_equal(baseline["alignment"][closest], original[:, 1]):
                raise ValueError(f"Window summary could not be reproduced for {layer}")
        labels, result, weights = fit_layer(x, original, split, index["seconds"], slots, saved["k"])
        report["layers"][layer] = result
        extra[layer] = dict(labels=base64.b64encode(labels.tobytes()).decode(),
                            covariance=result["covariance"], pairs=result["heldout"]["comparisons"],
                            stability=result["test_seed_ari"])
        params[layer] = dict(weights, mean=mean, sd=sd)
        print(layer, result["covariance"], "HMM steps", result["hmm_steps"],
              "test changes", result["heldout"]["comparisons"]["2-3"], flush=True)
    for layer, values in params.items():
        np.savez(DATA / layer / "gaussian.npz", **values)
    index["gaussian"] = extra
    summary = ROOT / "results"
    summary.mkdir(exist_ok=True)
    (summary / "oft_models.json").write_text(json.dumps(report, indent=2, allow_nan=False)+"\n", encoding="utf8")


def publish(index, dest=DATA / "index.js"):
    temporary = dest.with_suffix(".tmp")
    prefix = "window.SocoDataset=" if index.get("profile") == "clips" else "window.OFT="
    temporary.write_text(prefix + json.dumps(index, separators=(",", ":"), allow_nan=False)+"\n", encoding="utf8")
    temporary.replace(dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    configure("individual")
    current = json.loads((DATA / "index.js").read_text(encoding="utf8").removeprefix("window.OFT="))
    extend(current, read_features(args.source, current))
    publish(current)

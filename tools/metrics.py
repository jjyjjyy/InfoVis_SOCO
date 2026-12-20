import argparse
import base64
import json
from pathlib import Path

import numpy as np

from sources.oft import PAIRS, ROOT

LAYERS = ("individual", "pair", "group")


def movement(center, hz=10):
    steps = np.linalg.norm(np.diff(center, axis=2), axis=-1)
    residual = center[:, :, 1:-1] - (center[:, :, :-2] + center[:, :, 2:]) / 2
    jitter = 100 * np.sqrt(np.mean(np.sum(residual ** 2, axis=-1), axis=2))
    return {"distance_traveled": steps.sum(2), "max_speed": steps.max(2) * hz,
            "jitter": jitter, "speed_sd": (steps * hz).std(2)}


def measure(pose, size, ind, pair, group):
    center = pose[..., 1, :] / size[None, :, None, None]
    single = movement(center)
    dual, all_four = {}, {}
    for key in ("distance_traveled", "max_speed", "jitter"):
        fn = np.max if key == "max_speed" else np.mean
        dual[key] = fn(single[key][:, PAIRS], axis=2)
        all_four[key] = fn(single[key], axis=1)
    dual["mean_speed"] = pair["speed"]
    single.update(displacement=ind["simple"][:, 2], body_length=ind["simple"][:, 4],
                  body_length_sd=ind["simple"][:, 5])
    dual.update(zip(("distance_sd", "faster_speed", "slower_speed", "alignment"), pair["simple"].T[2:]))
    all_four.update(zip(("speed_sd", "spread_change", "closest_distance", "farthest_distance"), group["simple"].T[2:]))
    return {k: {name: a.reshape(-1) for name, a in data.items()}
            for k, data in zip(LAYERS, (single, dual, all_four))}


def attach(index, parts):
    for layer, slots in zip(LAYERS, (4, 6, 1)):
        if layer not in index["layers"]:
            continue
        fields = {}
        for name in parts[0][layer]:
            column = np.concatenate([p[layer][name] for p in parts]).astype("<f4")
            if len(column) != slots * index["seconds"] * len(index["recordings"]) or not np.isfinite(column).all():
                raise ValueError(f"Invalid values for {layer}.{name}")
            fields[name] = base64.b64encode(column.tobytes()).decode()
        index["layers"][layer]["metrics"] = fields


def subset(index, clips, parts, features):
    selected = []
    for i, clip in enumerate(clips["recordings"]):
        candidates = set(range(len(parts)))
        start, length = clip["start"], clips["seconds"]
        for layer, slots, values in zip(LAYERS, (4, 6, 1), features):
            encoded = clips["layers"][layer]["features"]
            expected = np.frombuffer(base64.b64decode(encoded), "<f4").reshape(-1, length * slots, 6)[i]
            actual = values.reshape(len(parts), index["seconds"] * slots, 6)
            candidates = {r for r in candidates if np.allclose(
                actual[r, start*slots:(start+length)*slots], expected, rtol=1e-5, atol=1e-6)}
        if len(candidates) != 1:
            raise ValueError(f"Cannot uniquely verify source windows for {clip['name']}")
        source = parts[candidates.pop()]
        selected.append({layer: {k: v[start*n:(start+length)*n] for k, v in source[layer].items()}
                         for layer, n in zip(LAYERS, (4, 6, 1))})
    return selected


def read(path):
    return json.loads(path.read_text(encoding="utf8").removeprefix("window.OFT=").removeprefix("window.SocoDataset="))


def main():
    from models import DATA, publish, read_features

    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--clips", action="store_true")
    args = parser.parse_args()
    index = read(DATA / "index.js")
    parts = []
    features = read_features(args.source, index, parts)
    for layer, values in zip(LAYERS, features):
        xy = np.frombuffer(base64.b64decode(index["layers"][layer]["xy"]), "<f4").reshape(-1, 2)
        if not np.allclose(values[:, :2], xy, atol=0.000051):
            raise ValueError(f"Window order changed in {layer}")
    attach(index, parts)
    if args.clips:
        path = ROOT / "data/clips/index.js"
        clips = read(path)
        attach(clips, subset(index, clips, parts, features))
        publish(clips, path)
    publish(index)


if __name__ == "__main__":
    main()

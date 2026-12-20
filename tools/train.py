import argparse
import base64
import json
from pathlib import Path

from sources.oft import configure, metadata, PAIRS, FRAMES, FPS, ROOT


def context(x, split):
    previous, following = np.roll(x, 1, axis=0), np.roll(x, -1, axis=0)
    previous[split != np.roll(split, 1)] = 0
    following[split != np.roll(split, -1)] = 0
    return np.concatenate((previous, x, following), axis=3).reshape(-1, 2, x.shape[3] * 3, x.shape[4])


def prepare(src, paths):
    rows = [[], [], []]
    recordings, measures = [], []
    for name, record in metadata(src).items():
        pose, log = load_pose(src, name, record, paths["pose"])
        ind, size = kinematics(pose)
        pair, group = relations(pose, size, ind)
        measures.append(measure(pose, size, ind, pair, group))
        for collection, features in zip(rows, [ind, pair, group]):
            collection.append(features)
        log["lengths"] = size.tolist()
        recordings.append(log)
        print("Loaded", name, log["offset"], flush=True)
    return [{k: np.concatenate([r[k] for r in row]) for k in row[0]} for row in rows], recordings, measures


def embed(rows, split, paths, history):
    ind, pair, _ = rows
    single, dual, group = [], [], []
    tr, (mu, sd) = scale(ind["translation"], split[0])
    np.savez(paths["individual"] / "inputs.npz", mu=mu, sd=sd)
    rel, (mu, sd) = scale(pair["relation"], split[1])
    np.savez(paths["pair"] / "inputs.npz", mu=mu, sd=sd)
    rel = context(rel.reshape(-1, 6, 2, 10, rel.shape[-1]), split[2])
    for seed in (73, 317, 593):
        body, h1 = fit("individual", (ind["graph"], tr), split[0], seed, paths["individual"] / f"net-{seed}.pt")
        print("Individual", seed, min(h1), flush=True)
        tokens = body.reshape(-1, 4, 2, 16)
        pair_tokens = context(tokens[:, np.asarray(PAIRS)], split[2])
        dyad, h2 = fit("pair", (rel, pair_tokens), split[1], seed, paths["pair"] / f"net-{seed}.pt")
        print("Pair", seed, min(h2), flush=True)
        history.append(dict(seed=seed, individual=h1, pair=h2))
        single.append(body)
        dual.append(dyad)
        mid = dyad[:, 2:4].reshape(-1, 6, 2, 16)
        group.append(np.concatenate([tokens.mean(1), tokens.std(1), mid.mean(1), mid.std(1)], axis=-1))
    return [single, dual, group]


def main(src):
    names = ["individual", "pair", "group"]
    paths = {k: configure(k) for k in names + ["pose"]}
    rows, records, measures = prepare(src, paths)
    order = [0, 1, 2, 4, 5, 3, 6, 7, 8]
    if len(records) != 9:
        raise ValueError("Expected the nine OF recordings")
    for i, r in enumerate(records):
        r["split"] = "train" if order[i] < 5 else "validation" if order[i] < 7 else "test"
    split = [np.repeat(order, FRAMES // FPS * n) for n in [4, 6, 1]]
    report = dict(reference="26_coop_YR@aa228b3", recordings=records, losses=[], layers={})
    encoded = embed(rows, split, paths, report["losses"])
    index = dict(recordings=records, seconds=FRAMES//FPS, fps=FPS, layers={})
    for layer, data, split_ids, reps in zip(names, rows, split, encoded):
        labels, metrics = cluster(reps, data, split_ids, paths[layer])
        print(layer, metrics["selected"], metrics["heldout_ari"], flush=True)
        report["layers"][layer] = metrics
        xy = np.round(data["xy"], 4).astype("<f4")
        if not np.isfinite(xy).all():
            raise ValueError("Non-finite coordinates")
        index["layers"][layer] = dict(k=metrics["selected"]["k"], moving=metrics["moving"],
            augmented=metrics["augmented"], extent=base64.b64encode(data["motion"].astype("<f4").tobytes()).decode(),
            labels=base64.b64encode(labels.astype("u1").tobytes()).decode(),
            xy=base64.b64encode(xy.tobytes()).decode(), ranges=np.stack([xy.min(0), xy.max(0)]).tolist(),
            ari=metrics["heldout_ari"], overlap=metrics["heldout_overlap"])
    summary = ROOT / "results"
    summary.mkdir(exist_ok=True)
    (summary / "oft.json").write_text(json.dumps(report, indent=2, allow_nan=False)+"\n", encoding="utf8")
    extend(index, [r["simple"] for r in rows])
    attach(index, measures)
    publish(index)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    configure("pose")
    import numpy as np
    import torch
    from pose import load_pose, kinematics, relations
    from encoder import fit
    from models import extend, publish
    from metrics import measure, attach
    from clusters import cluster, scale
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    main(args.source)

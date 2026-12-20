import numpy as np
from scipy.optimize import linear_sum_assignment
from sklearn.cluster import KMeans
from sklearn.metrics import adjusted_rand_score


def scale(x, split):
    x = x.astype("f")
    train = x[split < 5]
    axes = tuple(range(x.ndim - 1))
    mu = train.mean(axes)
    sd = train.std(axes).clip(.0001)
    return np.clip((x - mu) / sd, -6, 6), (mu, sd)


def training_sample(train, seed):
    ids = np.flatnonzero(train)
    return np.random.default_rng(seed).choice(ids, min(len(ids), 9500), replace=False)


def fit_centers(x, split, k, seed):
    idx = training_sample(split < 5, seed)
    km = KMeans(n_clusters=k, n_init=4, random_state=seed, max_iter=100, algorithm="lloyd").fit(x[idx])
    return km


def select(embeddings, split):
    val = (split == 5) | (split == 6)
    results, fits = [], {}
    for k in range(2, 17):
        models = [fit_centers(x, split, k, seed) for x, seed in zip(embeddings, [73, 317, 593])]
        fits[k] = models
        predictions = [m.predict(x[val]) for m, x in zip(models, embeddings)]
        def assess(idx):
            ari = np.mean([adjusted_rand_score(predictions[i][idx], predictions[j][idx])
                           for i, j in [(0, 1), (0, 2), (1, 2)]])
            gains = []
            for m, x, pred in zip(models, embeddings, predictions):
                v = x[val][idx]
                err = ((v - m.cluster_centers_[pred[idx]]) ** 2).sum()
                ref = ((v - x[split < 5].mean(0)) ** 2).sum()
                gains.append(1-err/ref)
            return float(ari), float(np.mean(gains))
        ari, gain = assess(slice(None))
        scores = [np.prod(assess(split[val] == v)) for v in [5, 6]]
        floor = min(np.bincount(p, minlength=k).min()/len(p) for p in predictions)
        results.append(dict(k=k, ari=ari, gain=gain, score=ari*gain, se=float(np.std(scores, ddof=1)/np.sqrt(2)),
                            min_share=float(floor), eligible=bool(floor >= .01 and ari > 0 and gain > 0)))
    good = [r for r in results if r["eligible"]]
    if not good:
        raise ValueError("No stable candidates")
    best = max(good, key=lambda r: r["score"])
    selected = next(r for r in good if r["score"] >= best["score"] - best["se"])
    return fits[selected["k"]], selected, results


def cluster(embeddings, features, split, target):
    raw = []
    for i, e in enumerate(embeddings):
        z, (mu, sd) = scale(e.reshape(len(e), -1), split)
        raw.append(z)
        np.savez(target / f"embedding{i}.npz", mu=mu, sd=sd)
    baseline, first, initial = select(raw, split)
    trace, (mean, std) = scale(features["trace"], split)
    weight = float(np.sqrt(raw[0].shape[1] / trace.shape[1]))
    mixed = [np.ascontiguousarray(np.column_stack([e, weight * trace]), dtype="f") for e in raw]
    models, selected, results = select(mixed, split)
    augmented = selected["score"] > first["score"]
    if augmented:
        raw = mixed
    else:
        models, selected = baseline, first
    np.savez(target / "trace.npz", mean=mean, std=std, weight=weight if augmented else 0.)
    k = selected["k"]
    primary = models[0].predict(raw[0])
    train, test = split < 5, split > 6
    def median(values, codes):
        return np.array([np.median(values[train & (codes == j)]) for j in range(k)])
    speeds = median(features["speed"], primary)
    order = np.argsort(np.argsort(speeds))
    primary = order[primary]
    simple, (mu, sd) = scale(features["simple"], split)
    base = fit_centers(simple, split, k, 73)
    other = base.predict(simple)
    counts = np.zeros((k, k), dtype=int)
    np.add.at(counts, (other[train], primary[train]), 1)
    row, aligned = linear_sum_assignment(-counts)
    assert np.array_equal(row, np.arange(k))
    other = aligned[other]
    np.savez(target / "clusters.npz", order=order, centers=np.stack([m.cluster_centers_ for m in models]),
             summary_mean=mu, summary_sd=sd, summary_centers=base.cluster_centers_, alignment=aligned)
    codes = [primary, other]
    motion = [np.nonzero(median(features["motion"], y) >= .25)[0].tolist() for y in codes]
    profile = []
    for y in codes:
        profile.append([dict(n=int((y == i).sum()), speed=float(median(features["speed"], y)[i]),
                             extent=float(median(features["motion"], y)[i])) for i in range(k)])
    test_codes = [m.predict(x[test]) for m, x in zip(models, raw)]
    stability = float(np.mean([adjusted_rand_score(test_codes[i], test_codes[j]) for i,j in [(0, 1), (0, 2), (1, 2)]]))
    report = dict(selected=selected, augmented=augmented, original=initial, with_trace=results, heldout_ari=stability, heldout_summary_ari=float(
        adjusted_rand_score(primary[test], other[test])), heldout_overlap=float((primary[test]==other[test]).mean()),
        n=len(split), moving=motion, profiles=profile)
    return np.stack(codes, axis=-1), report

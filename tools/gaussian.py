from itertools import combinations

import numpy as np
from scipy.optimize import linear_sum_assignment
from sklearn.metrics import adjusted_rand_score
from sklearn.mixture import GaussianMixture

from clusters import training_sample
from hmm import tracks, chronological, fit_transition, forward_backward


SEEDS = (73, 317, 593)


def fit_emissions(x, train, validation, k):
    candidates = []
    fitted = []
    for covariance in ("diag", "full"):
        models = []
        diagnostics = []
        for seed in SEEDS:
            ids = training_sample(train, seed)
            model = GaussianMixture(k, covariance_type=covariance, reg_covar=1e-3, random_state=seed,
                                    max_iter=300, tol=1e-4).fit(x[ids])
            models.append(model)
            codes = model.predict(x[validation])
            diagnostics.append(dict(seed=seed, steps=model.n_iter_, converged=bool(model.converged_),
                                    min_share=float(np.bincount(codes, minlength=k).min()/len(codes)),
                                    validation_ll=float(model.score(x[validation]))))
        score = float(np.mean([d["validation_ll"] for d in diagnostics]))
        eligible = all(d["converged"] and d["min_share"] >= .01 for d in diagnostics)
        candidates.append(dict(covariance=covariance, validation_ll=score, seeds=diagnostics, eligible=eligible))
        if eligible:
            fitted.append((score, models))
    if not fitted:
        raise ValueError(f"No eligible Gaussian model: {candidates}")
    return max(fitted, key=lambda item: item[0])[1], candidates


def decode(model, x, split, slots, seconds):
    marginal = model.predict_proba(x)
    likelihood_ratio = tracks(marginal / model.weights_, seconds, slots)
    train_tracks = np.repeat(split == "train", slots)
    transition, history = fit_transition(likelihood_ratio[train_tracks], model.weights_)
    posterior, _, gain = forward_backward(likelihood_ratio, model.weights_, transition)
    if not np.allclose(posterior.sum(-1), 1, atol=1e-8):
        raise ValueError("Non-normalized posteriors")
    log_gain = gain.reshape(len(split), slots).mean(1) / seconds
    codes = np.column_stack([marginal.argmax(1), chronological(posterior.argmax(2), slots)])
    return codes, transition, history, log_gain


def match_states(source, reference, k):
    counts = np.zeros((k, k), dtype=int)
    np.add.at(counts, (source, reference), 1)
    return linear_sum_assignment(-counts)[1]


def audit(labels, k, seconds, slots):
    counts = [np.bincount(y, minlength=k).tolist() for y in labels.T]
    windows = tracks(labels, seconds, slots)
    change = np.mean(windows[:, 1:] != windows[:, :-1], axis=(0, 1))
    comparisons = {}
    for i, j in combinations(range(labels.shape[1]), 2):
        a, b = labels[:, i], labels[:, j]
        comparisons[f"{i}-{j}"] = dict(ari=float(adjusted_rand_score(a, b)), agreement=float(np.mean(a == b)),
                                        changed=int(np.sum(a != b)))
    return dict(counts=counts, switch_rate=change.tolist(), comparisons=comparisons)


def fit_layer(x, original, split, seconds, slots, k):
    partitions = np.repeat(split, seconds*slots)
    train, val, test = [partitions == name for name in ("train", "validation", "test")]
    if not np.isfinite(x).all() or len(x) != len(partitions) or not (train|val|test).all():
        raise ValueError("Unexpected measurements or partition sizes")
    models, candidates = fit_emissions(x, train, val, k)
    predictions = [decode(m, x, split, slots, seconds) for m in models]
    first, transition, history, gain = predictions[0]
    order = match_states(first[train, 0], original[train, 0], k)
    labels = order[first]
    combined = np.column_stack([original, labels])
    stability = [float(np.mean([adjusted_rand_score(a[0][test, i], b[0][test, i])
                                for a, b in combinations(predictions, 2)])) for i in (0, 1)]
    model = models[0]
    summary = dict(k=k, n=len(x), train_sample=min(int(train.sum()), 9500), covariance=model.covariance_type,
                   candidates=candidates, alignment=order.tolist(), hmm_steps=len(history),
                   train_ll_gain=history[-1], validation_ll_gain=float(gain[split == "validation"].mean()),
                   test_ll_gain=float(gain[split == "test"].mean()), test_seed_ari=stability,
                   full=audit(combined, k, seconds, slots), heldout=audit(combined[test], k, seconds, slots))
    if not np.all(np.asarray(summary["full"]["counts"]) > 0):
        raise ValueError("Unoccupied state")
    params = dict(means=model.means_, weights=model.weights_, covariance=model.covariance_type,
                  covariances=model.covariances_, transition=transition, mapping=order)
    return labels.astype("u1"), summary, params

import numpy as np
from numba import njit


def tracks(values, seconds, slots):
    shaped = values.reshape(-1, seconds, slots, *values.shape[1:])
    return np.ascontiguousarray(shaped.swapaxes(1, 2).reshape(-1, seconds, *values.shape[1:]))


def chronological(values, slots):
    shaped = values.reshape(-1, slots, *values.shape[1:])
    return shaped.swapaxes(1, 2).reshape(-1, *values.shape[2:])


@njit
def forward_backward(evidence, initial, transition):
    series, seconds, k = evidence.shape
    counts = np.zeros((k, k))
    posterior = np.empty_like(evidence)
    gain = np.zeros(series)
    scale = np.empty(seconds)
    beta = np.empty(k)
    previous = np.empty(k)
    for s in range(series):
        for t in range(seconds):
            mass = 0.0
            for j in range(k):
                prior = initial[j]
                if t:
                    prior = 0.0
                    for i in range(k):
                        prior += posterior[s, t-1, i] * transition[i, j]
                posterior[s, t, j] = evidence[s, t, j] * prior
                mass += posterior[s, t, j]
            scale[t] = mass
            gain[s] += np.log(mass)
            for j in range(k):
                posterior[s, t, j] /= mass
        beta[:] = 1.0
        for t in range(seconds-1, 0, -1):
            previous[:] = 0.0
            for j in range(k):
                likelihood = beta[j] * evidence[s, t, j] / scale[t]
                for i in range(k):
                    factor = transition[i, j] * likelihood
                    counts[i, j] += posterior[s, t-1, i] * factor
                    previous[i] += factor
            for i in range(k):
                posterior[s, t-1, i] *= previous[i]
                beta[i] = previous[i]
    return posterior, counts, gain


def fit_transition(evidence, initial, tol=1e-6, max_iter=100):
    transition = np.tile(initial, (len(initial), 1))
    history = []
    for _ in range(max_iter):
        _, counts, gain = forward_backward(evidence, initial, transition)
        score = float(gain.mean() / evidence.shape[1])
        history.append(score)
        if not np.isfinite(score) or (len(history)>1 and score < history[-2]-1e-9):
            raise ValueError("Invalid HMM optimization")
        if len(history)>1 and score-history[-2] < tol:
            return transition, history
        counts = counts.clip(min=1e-12)
        transition = counts / counts.sum(axis=1, keepdims=True)
    raise ValueError("HMM transition fit did not converge")

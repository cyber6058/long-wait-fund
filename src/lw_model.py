"""Waiting-time model: piecewise-exponential survival fitted with gradient-boosted trees.

The wait is cut into periods. In each period an animal has a constant daily chance of leaving,
lambda = exp(trees(listing fields, period)). Trees are fitted with a Poisson loss whose offset is
log(days watched), which handles animals still waiting and animals first seen mid-wait.
"""
import json
import numpy as np
import pandas as pd
import lightgbm as lgb
from lw_data import AUSTIN, PETFINDER, columns

LANDMARK = 3.0  # days. Before this, exits are mostly owners collecting lost pets.
EDGES = np.array([3, 7, 14, 21, 30, 45, 60, 90, 120, 180, 270, 365, 730], float)
PF_EDGES = np.array([0, 1, 8, 31, 90], float)
TAIL_EDGES = np.array([120, 180, 270, 365, 730], float)


def design(d, schema):
    X = {c: d[c].to_numpy(float) for c in schema["num"]}
    for f, lv in schema["levels"].items():
        v = d[f].to_numpy()
        for x in lv:
            X[f"{f}={x}"] = (v == x).astype(np.float32)
    return pd.DataFrame(X)


def person_periods(d, edges, schema=AUSTIN, enter=None, leave=None, event=None):
    """One row per animal and period, with days watched and whether it left in that period."""
    enter = np.full(len(d), edges[0]) if enter is None else np.asarray(enter, float)
    leave = d.days.to_numpy(float) if leave is None else np.asarray(leave, float)
    event = d.event.to_numpy() if event is None else np.asarray(event)
    base = design(d, schema).to_numpy(np.float32)
    X, y, ex, idx = [], [], [], []
    for k in range(len(edges) - 1):
        lo, hi = np.maximum(edges[k], enter), np.minimum(edges[k + 1], leave)
        m = hi > lo
        X.append(np.c_[base[m], np.full(m.sum(), k, np.float32)])
        y.append((event[m] == 1) & (leave[m] <= edges[k + 1]))
        ex.append(hi[m] - lo[m]); idx.append(np.flatnonzero(m))
    return np.vstack(X), np.concatenate(y).astype(float), np.concatenate(ex), np.concatenate(idx)


class Trees:
    PARAMS = dict(objective="poisson", learning_rate=0.06, num_leaves=12, min_child_samples=150,
                  poisson_max_delta_step=0.7, lambda_l2=5.0, feature_fraction=0.8, bagging_fraction=0.8, bagging_freq=1,
                  seed=7, deterministic=True, force_row_wise=True, num_threads=4, verbose=-1)

    def __init__(self, edges=EDGES, rounds=400, schema=AUSTIN, **kw):
        self.edges, self.rounds, self.schema, self.params = edges, rounds, schema, {**self.PARAMS, **kw}

    def fit(self, pp, valid=None):
        X, y, ex, _ = pp
        self.base = float(np.log(y.sum() / ex.sum()))
        tr = lgb.Dataset(X, y, init_score=np.log(ex) + self.base, feature_name=[c.replace("=", "__") for c in columns(self.schema)])
        cb, vs = [], []
        if valid is not None:
            Xv, yv, ev, _ = valid
            vs = [lgb.Dataset(Xv, yv, init_score=np.log(ev) + self.base, reference=tr)]
            cb = [lgb.early_stopping(40, verbose=False)]
        self.bst = lgb.train(self.params, tr, self.rounds, valid_sets=vs, callbacks=cb)
        self.n = self.bst.best_iteration or self.rounds
        return self

    def log_rate(self, X):
        return self.base + self.bst.predict(X, raw_score=True, num_iteration=self.n)


class GroupRates:
    """Baselines: one smoothed exit rate per (group, period). No groups = the classic average curve."""

    def __init__(self, by=(), edges=EDGES, prior=20.0, schema=AUSTIN):
        self.by, self.edges, self.prior, self.schema = list(by), edges, prior, schema

    def _key(self, X):
        k = np.zeros(len(X), int)
        for c in self.by:
            v = X[:, columns(self.schema).index(c)]
            k = k * 5 + (np.digitize(v, [6, 12, 84]) if c == "age_months" else v.astype(int))
        return k

    def fit(self, pp, valid=None):
        X, y, ex, _ = pp
        t = pd.DataFrame({"g": self._key(X), "p": X[:, -1].astype(int), "y": y, "e": ex})
        r = t.groupby("p")[["y", "e"]].sum(); self.r = (r.y / r.e)
        g = t.groupby(["g", "p"])[["y", "e"]].sum()
        pr = self.r.reindex(g.index.get_level_values("p")).to_numpy()
        self.g = ((g.y + self.prior * 1) / (g.e + self.prior / pr)).to_dict()
        return self

    def log_rate(self, X):
        p = X[:, -1].astype(int); r = self.r.to_dict()
        return np.log([self.g.get((a, b), r[b]) for a, b in zip(self._key(X), p)])


class Linear:
    """Baseline: the same likelihood with a log-linear (Poisson regression) form."""

    def __init__(self, edges=EDGES, alpha=1e-4, schema=AUSTIN):
        self.edges, self.alpha, self.schema = edges, alpha, schema

    def _x(self, X):
        P = np.eye(len(self.edges) - 1)[X[:, -1].astype(int)]
        a = X[:, :1]
        return np.hstack([np.log1p(a), (a < 3), (a > 84), X[:, 1:-1], P, P * X[:, [columns(self.schema).index("species=dog")]]])

    def fit(self, pp, valid=None):
        from sklearn.linear_model import PoissonRegressor
        X, y, ex, _ = pp
        self.m = PoissonRegressor(alpha=self.alpha, max_iter=400).fit(self._x(X), y / ex, sample_weight=ex)
        return self

    def log_rate(self, X):
        return np.log(self.m.predict(self._x(X)))


def rates(model, d):
    """Daily exit rate for every animal (rows) and period (columns)."""
    base = design(d, model.schema).to_numpy(np.float32)
    return np.column_stack([np.exp(model.log_rate(np.c_[base, np.full(len(d), k, np.float32)]))
                            for k in range(len(model.edges) - 1)])


def future_survival(R, edges, waited, horizon):
    """P(still in care u days from now | already waited w days), u = 0..horizon. The final
    period's rate is carried forward beyond the last edge."""
    w = np.maximum(np.asarray(waited, float), edges[0])[:, None]
    t = w + np.arange(horizon + 1)[None, :]
    H = np.zeros_like(t); h0 = np.zeros((len(R), 1))
    for k in range(R.shape[1]):
        hi = edges[k + 1] if k < R.shape[1] - 1 else np.inf
        H += R[:, [k]] * np.clip(np.minimum(t, hi) - edges[k], 0, None)
        h0 += R[:, [k]] * np.clip(np.minimum(w, hi) - edges[k], 0, None)
    return np.exp(-(H - h0))


def care_days(S):
    """Mean and variance of care-days used by day 0..H. S[:, u] is the chance day u+1 is needed."""
    u = np.arange(S.shape[1] - 1)
    mean = np.cumsum(S[:, :-1], axis=1)
    second = np.cumsum((2 * u + 1) * S[:, :-1], axis=1)
    pad = np.zeros((len(S), 1))
    return np.hstack([pad, mean]), np.hstack([pad, np.maximum(second - mean ** 2, 0)])


def add_tail(R, d, tail):
    """The PetFinder.my data stops at day 90. Later periods take its last rate times a ratio measured in Austin."""
    m = np.array([tail[x] for x in d.species])
    return np.hstack([R, R[:, -1:] * m])


def export(model, path, meta):
    """Trees -> compact JSON that a 40-line JavaScript function can score."""
    def walk(n, t):
        if "leaf_value" in n and "split_index" not in n:
            t.append([round(n["leaf_value"], 5)]); return len(t) - 1
        i = len(t); t.append(None)
        l = walk(n["left_child"], t); r = walk(n["right_child"], t)
        thr = float(n["threshold"])
        t[i] = [n["split_feature"], round(thr, 4) if thr > 1e-6 else 0, l, r]
        return i
    trees = []
    for tr in model.bst.dump_model(num_iteration=model.n)["tree_info"]:
        t = []; walk(tr["tree_structure"], t); trees.append(t)
    out = {"cols": columns(model.schema), **model.schema, "edges": list(map(float, model.edges)), "base": model.base, "trees": trees, **meta}
    with open(path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    return out

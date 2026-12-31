"""Validation of the numbers the product shows: bill forecasts, run-out dates and who waits longest."""
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score
from lw_model import *

COST = {"dog": 5.0, "cat": 2.5}  # RM a day, demo default; only the dog:cat ratio affects error rates
Z80 = 1.2816
PACE_LIMITS = (0.2, 5.0)
DAY = np.timedelta64(1, "D")


def window(ep, a, b):
    """Arrivals in [a, b), watched only until b: nothing after b can leak in."""
    d = ep[(ep.start >= a) & (ep.start < b)].copy()
    lim = (pd.Timestamp(b) - d.start).dt.total_seconds() / 86400
    d["event"] = np.where(d.days > lim, 0, d.event)
    d["days"] = np.minimum(d.days, lim)
    return d[d.days > LANDMARK].reset_index(drop=True)


def deviance(model, pp):
    X, y, ex, i = pp
    r = model.log_rate(X)
    return float((np.exp(r) * ex - y * r).sum() / (i.max() + 1))


def rescuers(d, kind, size=25):
    """Split animals among pretend rescuers. 'mixed' = at random. 'specialist' = alike animals together
    (someone who takes seniors, someone who takes kittens), where an average curve should struggle."""
    n = max(1, len(d) // size)
    if kind == "mixed":
        key = np.random.default_rng(11).permutation(len(d))
    else:
        o = pd.DataFrame({"s": d.species, "b": d.breed, "a": np.digitize(d.age_months, [3, 12, 84]), "g": d.group})
        key = np.empty(len(d), int); key[np.lexsort((o.g, o.b, o.a, o.s))] = np.arange(len(d))
    return key * n // len(d)


def snapshots(ep, R, edges, dates, kind, horizon=90, pace_prior=None, seed=5):
    """Stand on each date, forecast every rescuer's bill for the animals in care, compare with what happened."""
    rng = np.random.default_rng(seed)
    start = ep.start.to_numpy(); days = ep.days.to_numpy(); ev = ep.event.to_numpy()
    cost = ep.species.map(COST).to_numpy(); rows, who = [], []
    for s in pd.to_datetime(dates):
        w = (s.to_datetime64() - start) / DAY
        ix = np.flatnonzero((w >= LANDMARK) & (days > w))
        g = rescuers(ep.iloc[ix], kind)
        mult = np.ones(len(ix))
        if pace_prior is not None:
            # Exactly what the web form asks: how many of yours went home in the last 90 days, and how many
            # you usually care for. Expected exits = animals x 90 days x the model's average daily rate.
            gone = ((ev == 1) & (days >= np.maximum(w - 90, LANDMARK)) & (days <= w)).sum()
            size = np.bincount(g); share = size / len(g)
            per = np.clip(np.searchsorted(edges, w[ix], side="right") - 1, 0, R.shape[1] - 1)
            rate = np.bincount(g, R[ix, per]) / size
            earlier = np.mean([((w - b >= LANDMARK) & (days > w - b)).sum() for b in (0, 30, 60, 90)])
            o = rng.binomial(gone, share)
            mult = ((pace_prior + o) / (pace_prior + earlier * share * 90 * rate))[g]
        S = future_survival(R[ix] * mult[:, None], edges, w[ix], horizon)
        m, v = care_days(S)
        left = days[ix] - w[ix]
        used = np.minimum(left[:, None], np.arange(horizon + 1))
        c = cost[ix]
        for j in range(g.max() + 1):
            q = g == j; cq = c[q][:, None]
            pm, pv, act = (cq * m[q]).sum(0), (cq ** 2 * v[q]).sum(0), (cq * used[q]).sum(0)
            burn = c[q].sum(); cash = burn * rng.uniform(15, 40)
            day = lambda curve: int(np.argmax(curve > cash)) if curve[-1] > cash else horizon
            rows.append(dict(date=s, n=q.sum(), burn=burn, act30=act[30], act90=act[90], p30=pm[30], p90=pm[90], sd90=pv[90] ** .5,
                             stay90=burn * 90, run_act=day(act), run_pred=day(pm), run_stay=int(cash / burn) + 1))
        who.append(pd.DataFrame({"ix": ix, "date": s, "resc": g, "waited": w[ix], "left": left,
                                 "rest": m[:, -1], "p30": S[:, 30], "p60": S[:, 60], "p90": S[:, 90]}))
    return pd.DataFrame(rows), pd.concat(who, ignore_index=True)


def bill_scores(b, k=1.0):
    e = b.p90 - b.act90
    lo, hi = b.p90 - Z80 * k * b.sd90, b.p90 + Z80 * k * b.sd90
    return {"bill_error_90d_%": 100 * e.abs().sum() / b.act90.sum(), "bias_%": 100 * e.sum() / b.act90.sum(),
            "runout_median_err_days": float((b.run_pred - b.run_act).abs().median()),
            "runout_within_7d_%": 100 * ((b.run_pred - b.run_act).abs() <= 7).mean(),
            "cover80_%": 100 * ((b.act90 >= lo) & (b.act90 <= hi)).mean()}


def width_factor(b, target=.8):
    """Rescuer bills vary more than independent animals would; widen the band until it covers."""
    return float(np.quantile((b.act90 - b.p90).abs() / b.sd90, target) / Z80)


def top_fifth(w, score, day=60):
    """Each rescuer can cover a fifth of their animals. How many of those were really still waiting?"""
    t = w.assign(s=score, y=w.left > day)
    t["rank"] = t.groupby(["date", "resc"]).s.rank(ascending=False, method="first")
    n = t.groupby(["date", "resc"]).s.transform("size")
    return 100 * t[t["rank"] <= np.ceil(n / 5)].y.mean()


def boot_diff(a, b, col="date", reps=500, seed=1):
    """Paired bootstrap over dates of the difference in 90-day bill error (a - b), in points."""
    A = pd.DataFrame({"d": a[col], "x": (a.p90 - a.act90).abs(), "y": (b.p90 - b.act90).abs(), "t": a.act90}).groupby("d").sum()
    r = np.random.default_rng(seed); s = [A.iloc[r.integers(0, len(A), len(A))].sum() for _ in range(reps)]
    d = [100 * (q.x - q.y) / q.t for q in s]
    return np.percentile(d, [2.5, 97.5]).round(2).tolist()


# ---------- PetFinder.my: real rescuers, no dates ----------

def oof_rates(d, make, folds=5):
    """Out-of-fold daily rates. A rescuer is never in both training and test, and the number of trees
    is chosen on a separate slice of the training rescuers."""
    from sklearn.model_selection import GroupKFold, GroupShuffleSplit
    take = lambda q, i: q.iloc[i].reset_index(drop=True)
    pp = lambda q: person_periods(q, PF_EDGES, PETFINDER, enter=np.zeros(len(q)))
    R, dev, n = np.zeros((len(d), 4)), np.zeros(folds), []
    for f, (a, b) in enumerate(GroupKFold(folds).split(d, groups=d.group)):
        A, B = take(d, a), take(d, b)
        i, j = next(GroupShuffleSplit(1, test_size=.15, random_state=0).split(A, groups=A.group))
        m = make().fit(pp(take(A, i)), pp(take(A, j)))
        R[b] = rates(m, B); dev[f] = deviance(m, pp(B)); n.append(getattr(m, "n", 0))
    return R, dev, n


def long_wait(R):
    """Chance of waiting more than 30 days from the day of listing."""
    return np.exp(-(R[:, :3] * np.diff(PF_EDGES)[:3]).sum(1))


def exits_expected(R, edges, days):
    """Exits the model expects over the days each animal was actually watched."""
    t = np.minimum(np.asarray(days, float), 90)[:, None]
    hi = np.r_[edges[1:-1], np.inf]
    return (R * np.clip(np.minimum(t, hi) - edges[:-1], 0, None)).sum(1)


def rescuer_bills(d, R, edges, keep, mult=None):
    """Food bill for the first 90 days of each rescuer's listings: forecast, spread, and what happened."""
    q = d[keep]; r = R[keep] if mult is None else R[keep] * mult[keep][:, None]
    m, v = care_days(future_survival(r, edges, np.zeros(len(q)), 90))
    c = (q.species.map(COST) * q.quantity).to_numpy()
    t = pd.DataFrame({"g": q.group.to_numpy(), "p90": c * m[:, -1], "v": c ** 2 * v[:, -1], "act90": c * np.minimum(q.days, 90), "stay90": c * 90, "n": 1})
    b = t.groupby("g").sum(); b["sd90"] = b.v ** .5
    return b.reset_index()


def err(b, col="p90"):
    return 100 * (b[col] - b.act90).abs().sum() / b.act90.sum()


def cover(b, k):
    return 100 * ((b.act90 - b.p90).abs() <= Z80 * k * b.sd90).mean()


def boot_rescuers(a, b, reps=1000, seed=1):
    """95% interval for the difference in bill error (a - b, points), resampling rescuers."""
    r = np.random.default_rng(seed); x = ((a.p90 - a.act90).abs() - (b.p90 - b.act90).abs()).to_numpy(); t = a.act90.to_numpy()
    ix = r.integers(0, len(t), (reps, len(t)))
    return np.percentile(100 * x[ix].sum(1) / t[ix].sum(1), [2.5, 97.5]).round(1).tolist()


def pace_test(d, R, edges, priors, reps=10, seed=2, min_n=10):
    """Real rescuers with at least `min_n` listings. A random half is their track record, the other half is
    forecast. Likely litter mates (same rescuer, species and age) always stay on the same side. The prior is chosen on half of the rescuers and scored on the rest, then the roles swap."""
    rng = np.random.default_rng(seed); size = d.group.map(d.group.value_counts()).to_numpy()
    big = size >= min_n; g = d.group.to_numpy()
    litter = pd.factorize(pd.Series(list(zip(d.group, d.species, d.age_months))))[0]; exp = exits_expected(R, edges, d.days)
    out, picks, n = {"without": [], "with": []}, [], len(np.unique(g[big]))
    for _ in range(reps):
        hist = (rng.random(litter.max() + 1) < .5)[litter]; side = rng.random(g.max() + 1) < .5; bills = {}
        o = np.bincount(g, d.event * hist, g.max() + 1); e = np.bincount(g, exp * hist, g.max() + 1)
        for a in [None, *priors]:
            bills[a] = rescuer_bills(d, R, edges, big & ~hist, None if a is None else np.clip((a + o) / (a + e), *PACE_LIMITS)[g])
        for pick_on in (True, False):
            s = {a: side[b.g] == pick_on for a, b in bills.items()}
            best = min(priors, key=lambda a: err(bills[a][s[a]])); picks.append(best)
            out["without"].append(bills[None][~s[None]]); out["with"].append(bills[best][~s[best]])
    w, p = pd.concat(out["without"]), pd.concat(out["with"])
    return {"rescuers": n, "without": err(w), "with": err(p), "prior": int(np.median(picks)), "bills": p, "bills_without": w}


def boot_repeats(a, b, reps=1000, seed=1):
    """As boot_rescuers, but each rescuer appears in several random splits: pool their errors first."""
    f = lambda t: pd.DataFrame({"g": t.g, "e": (t.p90 - t.act90).abs(), "t": t.act90}).groupby("g").sum()
    A, B = f(a), f(b); x = (A.e / A.t.mean() - B.e / B.t.mean()).to_numpy(); r = np.random.default_rng(seed)
    return np.percentile(100 * x[r.integers(0, len(x), (reps, len(x)))].mean(1), [2.5, 97.5]).round(1).tolist()

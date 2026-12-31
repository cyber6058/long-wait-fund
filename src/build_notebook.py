"""Writes notebook/long-wait-fund.ipynb. The three modules are embedded, so the notebook stands alone on Kaggle."""
import nbformat as nbf
C = []
md = lambda s: C.append(nbf.v4.new_markdown_cell(s.strip()))
code = lambda s: C.append(nbf.v4.new_code_cell(s.strip()))
mod = lambda f: code(f"%%writefile {f}\n" + open(f"src/{f}", encoding="utf8").read())

md("""
# The Long Wait Fund: when does the food money run out, and who will still be waiting?

A rescuer with a dozen animals does not know what the next two months cost, because nobody knows who will be gone next week.
This notebook builds the model behind a fundraising page that answers two questions:

1. **How big is the bill, and on which date does the money run out?** That sets the goal and the date donors see.
2. **Which animals will still be waiting?** That decides where a gift goes first.

The model runs in the visitor's browser as a small JSON file. This notebook trains it, tests it against sensible baselines, shows where it fails, and exports the exact file the website loads.

| Data | Use |
|---|---|
| PetFinder.my Adoption Prediction (competition data, 14,993 listings, 5,595 real rescuers) | trains the site's model; tests bills and pace on real Malaysian rescuers |
| City of Austin open data (Public Domain, 163,325 shelter stays with exact dates) | tests run-out *dates*, which PetFinder.my's banded data cannot; supplies the shape of the wait after day 90 |

No PetFinder.my website or app was accessed. No listing row is printed or exported here: the output files hold model weights and summary numbers only.
""")
md("## 1. Code\nThree short modules: data, model, evaluation.")
for f in ("lw_data.py", "lw_model.py", "lw_eval.py"):
    mod(f)
code("""
import json, time, warnings
import matplotlib.pyplot as plt
warnings.filterwarnings("ignore")
from lw_data import *; from lw_model import *; from lw_eval import *
plt.rcParams.update({"figure.dpi": 110, "axes.spines.top": False, "axes.spines.right": False, "font.size": 9})
BLUE, GREY, YELLOW = "#2447a8", "#8a94a6", "#c98a00"
T0 = time.time(); OUT = {}
""")
md("""
## 2. PetFinder.my listings
`AdoptionSpeed` is a waiting time in bands: same day, 1-7, 8-30, 31-90 days, or not adopted after 100. That is a survival problem: the last band is not "slow", it is **still waiting when we stopped looking**.
We use only what a rescuer can type into a form. State, names and free text are left out.
""")
code("""
pf = check(load_petfinder(), PETFINDER); long30 = (pf.speed >= 3).astype(int); per = pf.group.map(pf.group.value_counts()).to_numpy()
print(f"{len(pf):,} listings, {pf.group.nunique():,} rescuers, {(pd.Series(per[per >= 5]).size):,} listings from rescuers with 5 or more")
display(pf.groupby("species").speed.value_counts(normalize=True).unstack().mul(100).round(1).rename(columns={0: "same day", 1: "1-7 days", 2: "8-30", 3: "31-90", 4: "not by 100"}))
""")
md("""
## 3. Model and baselines
The wait is cut into periods, each with its own daily chance of adoption. Boosted trees learn that chance from the listing (Poisson loss with days watched as offset, so unfinished waits count correctly).
The baselines are what a careful volunteer could do instead: one **average curve**; a **table** by species and age; a **linear** model on the same fields.

**Validation is by rescuer.** Five folds, no rescuer in both training and test, tree count chosen on a separate slice of training rescuers. A random split would leak litter mates and house style.
""")
code("""
kw = dict(edges=PF_EDGES, schema=PETFINDER); TREE = dict(rounds=800, num_leaves=8, min_child_samples=80, learning_rate=.04)
MAKE = {"average curve": lambda: GroupRates(**kw), "species and age table": lambda: GroupRates(["species=cat", "age_months"], **kw),
        "linear": lambda: Linear(**kw), "boosted trees": lambda: Trees(**kw, **TREE)}
RP, rows, folds = {}, {}, {}
for n, make in MAKE.items():
    RP[n], dev, used = oof_rates(pf, make); folds[n] = dev; p = long_wait(RP[n]); top = np.argsort(-p)[:len(p) // 5]
    rows[n] = {"AUC, waits over 30 days": .5 if n == "average curve" else roc_auc_score(long30, p), "neg. log-likelihood": dev.mean(),
               "long waits among top fifth, %": 100 * long30[top].mean() if n != "average curve" else 100 * long30.mean(), "forecast %": 100 * p.mean(), "actual %": 100 * long30.mean()}
ROUNDS = int(np.median(used)); cv = pd.DataFrame(rows).T; display(cv.round(3)); print("trees per fold:", used)
print("trees beat linear in", int((folds["boosted trees"] < folds["linear"]).sum()), "of 5 folds, and the table in", int((folds["boosted trees"] < folds["species and age table"]).sum()), "of 5")
OUT["listing"] = cv.round(3).reset_index().rename(columns={"index": "method"}).to_dict("records")
""")
md("""
(The average curve gives every listing the same score inside a fold, so its AUC is 0.5 by definition.)

## 4. Real rescuers: is the food bill right?
This is the number the page shows, so it is the number we test. For each real rescuer with at least five listings: forecast food for the first 90 days of all their animals, compare with what the bands say happened (an adoption is placed mid-band).
"Everyone stays" is the sum most people do on paper: animals x cost x days.
""")
code("""
big = per >= 5; BP = {n: rescuer_bills(pf, R, PF_EDGES, big) for n, R in RP.items()}; b0 = BP["boosted trees"]
bills = pd.DataFrame({"everyone stays": {"bill error, %": err(b0, "stay90"), "bias, %": 100 * (b0.stay90 - b0.act90).sum() / b0.act90.sum()},
                      **{n: {"bill error, %": err(b), "bias, %": 100 * (b.p90 - b.act90).sum() / b.act90.sum()} for n, b in BP.items()}}).T
print(len(b0), "rescuers"); display(bills.round(1))
CI = {n: boot_rescuers(b0, BP[n]) for n in ["average curve", "species and age table", "linear"]}; print("change in bill error, trees minus baseline, points (95% interval over rescuers):", CI)
OUT["pf_bills"] = bills.round(1).reset_index().rename(columns={"index": "method"}).to_dict("records"); OUT["pf_bill_ci"] = CI; OUT["pf_rescuers"] = len(b0)
""")
md("""
## 5. Rescuers differ. Do two numbers from them help?
Some rescuers rehome twice as fast as others with similar animals. The form asks *how many do you usually care for* and *how many left in the last 90 days*. One multiplier corrects the pace: (prior + exits seen) / (prior + exits expected), limited to between 0.2 and 5.

Test: for each rescuer with ten or more listings, a random half is their track record and the other half is forecast. Likely litter mates (same rescuer, species and age) always stay on the same side; without that rule the gain looked much bigger. The prior is chosen on half of the rescuers and scored on the other half.
We also try the model trained **only on Austin**, as a stand-in for a country with no data of its own.

**Reading it honestly:** the error drops, but the 95% interval printed below can include zero, so the gain may be chance. The two boxes on the form are optional.
""")
code("""
ep, source = load_austin(); ep = check(ep, AUSTIN); full = ep[ep.days > LANDMARK].reset_index(drop=True)
PRIORS = [1, 2, 5, 10, 20, 40, 80]
au = Trees(rounds=400).fit(person_periods(window(ep, "2013-10-01", "2025-05-05"), EDGES)); R_AU = rates(au, pf.assign(source="stray"))
PT = {"average curve": pace_test(pf, RP["average curve"], PF_EDGES, PRIORS), "boosted trees": pace_test(pf, RP["boosted trees"], PF_EDGES, PRIORS), "trained on Austin only": pace_test(pf, R_AU, EDGES, PRIORS)}
pt = pd.DataFrame({n: {"bill error without track record, %": r["without"], "with track record, %": r["with"], "prior chosen": r["prior"]} for n, r in PT.items()}).T
print(PT["boosted trees"]["rescuers"], "rescuers"); display(pt.round(1))
r = PT["boosted trees"]; CIP = boot_repeats(r["bills"], r["bills_without"]); print("trees, change from the track record (95% interval over rescuers):", CIP)
PACE, K, K0 = r["prior"], width_factor(r["bills"]), width_factor(b0)
rng = np.random.default_rng(4); h = pd.Series(rng.random(pf.group.max() + 1) < .5); kA = width_factor(b0[b0.g.map(h)])
print(f"band width factor {K:.2f} with track record, {K0:.2f} without. Set on half of the rescuers, the 80% band covers {cover(b0[~b0.g.map(h)], kA):.0f}% of the other half.")
OUT["pace"] = {"table": pt.round(1).reset_index().rename(columns={"index": "method"}).to_dict("records"), "ci": CIP, "rescuers": PT["boosted trees"]["rescuers"], "prior": PACE, "k": K, "k0": K0, "coverage": cover(b0[~b0.g.map(h)], kA)}
""")
md("""
Real rescuers' bills spread about 1.6 times wider than independent animals would. The date range on the page is widened to match.

## 6. Is the *date* right? Austin, with real calendars
PetFinder.my's bands cannot test a run-out date, and nobody recorded when each listing began. Austin's shelter data has both.
Here the same method is trained on arrivals up to June 2021, tuned on the next year and tested on July 2022 to May 2025. On the first of each month we stand in the past, take the animals in care, split them among pretend rescuers with 25 each, give each some cash, and forecast the day it ends.

- **mixed**: animals assigned at random. **specialist**: similar animals together, such as a senior-dog rescuer.
- The clock starts on day 3, because earlier exits are mostly owners collecting a lost pet. Any exit ends the bill, including transfers and deaths.
""")
code("""
display(full.groupby(full.start.dt.year).days.agg(stays="size", median_days="median").round(1).T)
tr = window(ep, "2013-10-01", "2021-07-01"); va = window(ep, "2021-07-01", "2022-07-01"); te = window(ep, "2022-07-01", "2025-05-05")
PP = {k: person_periods(d, EDGES) for k, d in dict(tr=tr, va=va, te=te).items()}
MODELS = {"average curve": GroupRates(), "species and age table": GroupRates(["species=cat", "age_months"]), "linear": Linear(), "boosted trees": Trees(rounds=800)}
hist = full[full.start >= "2020-07-01"].reset_index(drop=True); VD = pd.date_range("2021-10-01", "2022-04-01", freq="MS"); TD = pd.date_range("2022-10-01", "2025-02-01", freq="MS")
RATE = {n: rates(m.fit(PP["tr"], PP["va"]), hist) for n, m in MODELS.items()}; BT, rows = {}, []
for kind in ["mixed", "specialist"]:
    for n in MODELS:
        k = width_factor(snapshots(hist, RATE[n], EDGES, VD, kind)[0]); b, w = snapshots(hist, RATE[n], EDGES, TD, kind); BT[n, kind] = (b, w)
        rows.append({"rescuers": kind, "method": n, **bill_scores(b, k)})
    rows.append({"rescuers": kind, "method": "everyone stays", "bill_error_90d_%": err(b, "stay90"), "runout_median_err_days": (b.run_stay - b.run_act).abs().median(), "runout_within_7d_%": 100 * ((b.run_stay - b.run_act).abs() <= 7).mean()})
dates = pd.DataFrame(rows).set_index(["rescuers", "method"]); print(len(b), "forecasts per kind"); display(dates.round(1))
CI2 = {f"{kind}: trees minus {n}": boot_diff(BT["boosted trees", kind][0], BT[n, kind][0]) for kind in ["mixed", "specialist"] for n in ["average curve", "species and age table"]}; print(json.dumps(CI2))
OUT["dates"] = [{"rescuers": i[0], "method": i[1], **{k: (None if pd.isna(v) else round(float(v), 1)) for k, v in r.items()}} for i, r in dates.iterrows()]
""")
md("""
**Reading it honestly.** Most of the gain comes from modelling exits at all. In one shelter, with animals shared out at random, individual differences average out and the trees beat the average curve by under half a point.
They earn their place when a rescuer's animals are alike, and section 4 shows they do better on real rescuers too. (The monthly windows overlap, so these intervals are slightly too narrow.)

## 7. Who will still be here in 60 days?
Suppose a rescuer can sponsor one animal in five. How often is the chosen animal really still waiting 60 days later?
""")
code("""
b, w = BT["boosted trees", "mixed"]; y = w.left > 60
SCORES = {"pick at random": None, "oldest animal": hist.age_months.to_numpy()[w.ix], "waited longest so far": w.waited, "species and age table": BT["species and age table", "mixed"][1].rest, "boosted trees": w.rest}
who = pd.DataFrame({n: {"still waiting among chosen fifth, %": 100 * y.mean() if s is None else top_fifth(w, np.asarray(s)), "AUC": .5 if s is None else roc_auc_score(y, s)} for n, s in SCORES.items()}).T; display(who.round(3)); r = []
for lo, hi in [(3, 14), (14, 30), (30, 90), (90, 2000)]:
    q = w[(w.waited >= lo) & (w.waited < hi)]; z = q.left > 60
    r.append({"already waited": f"{lo}-{hi} days" if hi < 2000 else "90+ days", "animals": len(q), "still here after 60 days, %": 100 * z.mean(), "forecast, %": 100 * q.p60.mean(), "AUC trees": roc_auc_score(z, q.rest), "AUC days waited": roc_auc_score(z, q.waited)})
band = pd.DataFrame(r).set_index("already waited"); display(band.round(2))
OUT["who"] = who.round(3).reset_index().rename(columns={"index": "method"}).to_dict("records"); OUT["bands"] = band.round(3).reset_index().to_dict("records")
""")
md("""
"Waited longest so far" is a strong rule that any volunteer can apply. The model's advantage is with **recent arrivals**, where days waited says almost nothing yet.

## 8. Error analysis on PetFinder.my listings
""")
code("""
p = long_wait(RP["boosted trees"]); rel = pd.DataFrame({"forecast": p, "actual": long30}).groupby(pd.qcut(p, 10)).agg(forecast=("forecast", "mean"), actual=("actual", "mean"), n=("actual", "size"))
fig, ax = plt.subplots(1, 2, figsize=(9, 3.4)); ax[0].plot([0, 1], [0, 1], color=GREY, lw=1, ls="--"); ax[0].plot(rel.forecast, rel.actual, "o-", color=BLUE, lw=2)
ax[0].set(xlabel="forecast chance of waiting over 30 days", ylabel="share that did", title="Calibration, unseen rescuers", xlim=(0, 1), ylim=(0, 1))
t = b0.sort_values("act90"); ax[1].scatter(t.act90, t.p90, s=10, color=BLUE, alpha=.5); m = t.act90.max(); ax[1].plot([20, m], [20, m], color=GREY, lw=1, ls="--"); ax[1].set(xscale="log", yscale="log", xlabel="actual 90-day bill (RM)", ylabel="forecast (RM)", title="One dot per real rescuer")
plt.tight_layout(); plt.savefig("fig_errors.png"); plt.show()
rest = care_days(future_survival(RP["boosted trees"], PF_EDGES, np.zeros(len(pf)), 90))[0][:, -1]; act = np.minimum(pf.days, 90)
slices = {"dogs": pf.species.eq("dog"), "cats": pf.species.eq("cat"), "under 3 months": pf.age_months < 3, "3 to 11 months": pf.age_months.between(3, 11), "1 to 5 years": pf.age_months.between(12, 60), "over 5 years": pf.age_months > 60,
          "sick or injured": pf.health.eq("sick_or_injured"), "no photo": pf.photos.eq(0), "groups of animals": pf.quantity > 1, "rescuer's only listing": per == 1, "rescuer with 50+": per >= 50}
sl = pd.DataFrame({k: {"listings": m.sum(), "actual days in first 90": act[m].mean(), "forecast": rest[m].mean(), "bias, days": (rest - act)[m].mean(), "mean abs error, days": (rest - act)[m].abs().mean(), "AUC": roc_auc_score(long30[m], p[m])} for k, m in slices.items() if long30[m].nunique() == 2}).T
display(sl.round(2)); OUT["reliability"] = rel.round(4).to_dict("records"); OUT["slices"] = sl.round(2).reset_index().rename(columns={"index": "group"}).to_dict("records")
""")
md("""
A single animal is hard to predict: the typical miss is about four weeks out of 90 days. That is why the page shows a chance per animal and a date with a range for the group, and never an adoption date.

## 9. What if someone lies to get more?
Listing fields are typed by the person who receives the money. We re-score listings after changing one field and look at how far the expected care-days move.
""")
code("""
Sx = pf.sample(min(4000, len(pf)), random_state=0).reset_index(drop=True); allm = Trees(**kw, **{**TREE, "rounds": ROUNDS}).fit(person_periods(pf, PF_EDGES, PETFINDER, enter=np.zeros(len(pf))))
rst = lambda d: care_days(future_survival(rates(allm, d), PF_EDGES, np.full(len(d), 14.0), 90))[0][:, -1]
base = rst(Sx); g = {}
for label, f, v in [("say it is sick", "health", "sick_or_injured"), ("say it is unsterilised", "fixed", "no"), ("say it is 10 years old", "age_months", 120.0), ("say there are no photos", "photos", 0.0)]:
    m = Sx[f] != v; X = Sx[m].copy(); X[f] = v; diff = rst(X) - base[m]; g[label] = {"average change, days of 90": diff.mean(), "95th percentile, days": np.percentile(diff, 95)}
lie = pd.DataFrame(g).T; display(lie.round(1)); OUT["gaming"] = lie.round(1).reset_index().rename(columns={"index": "claim"}).to_dict("records")
""")
md("""
The site uses this. Old age, sickness and missing photos are marked for proof when they lengthen a forecast by more than a week, and no animal can be paid more than 60 days ahead.

## 10. Export the site's model
Trained on all listings. The data stops at day 90, so later periods take the model's last rate times a ratio **borrowed from Austin** (rate in that period / rate in days 31-90, by species). This tail cannot be checked on PetFinder.my data.
The file holds tree weights and summary numbers. The check file for the JavaScript version uses 200 **randomly generated** animals, not listings.
""")
code("""
tail = {}
for sp in ["dog", "cat"]:
    q = full[full.species == sp].reset_index(drop=True); X, yy, ex, _ = person_periods(q, np.r_[3, 31, 90, TAIL_EDGES]); k = X[:, -1].astype(int); r = np.bincount(k, yy) / np.bincount(k, ex); tail[sp] = (r[2:] / r[1]).round(4).tolist()
print("rate relative to days 31-90, for", ["90-120", "120-180", "180-270", "270-365", "365+"], tail)
meta = {"source": "PetFinder.my Adoption Prediction, tail after day 90 from City of Austin open data", "tail": tail, "tail_edges": TAIL_EDGES.tolist(), "k": K, "k0": K0, "pace_prior": PACE, "pace_limits": PACE_LIMITS}
export(allm, "model.json", meta); print(f"model.json {os.path.getsize('model.json') / 1024:.0f} KB, {allm.n} trees")
rng = np.random.default_rng(3); N = 200
fx = pd.DataFrame({"age_months": rng.integers(0, 150, N).astype(float), "photos": rng.integers(0, 12, N).astype(float), "quantity": 1.0, **{f: rng.choice(v, N) for f, v in PETFINDER["levels"].items()}})
wt = rng.integers(0, 400, N).astype(float); mu = rng.uniform(.3, 2, N); E = np.r_[PF_EDGES, TAIL_EDGES]; S = future_survival(add_tail(rates(allm, fx), fx, tail) * mu[:, None], E, wt, 90); m90, v90 = care_days(S)
fx.assign(waited=wt, mult=mu, p30=S[:, 30], p60=S[:, 60], mean90=m90[:, -1], var90=v90[:, -1]).to_json("fixtures.json", orient="records")
""")
md("""
## 11. Money in, money out, per 1,000 monthly visitors
**These are assumptions, not results.** No real gift has been taken. The anchor is M+R Benchmarks 2026 (mostly large US nonprofits): 1.6% of website visitors gave in 2025. We also show half and a quarter of that, with small gifts. The gateway fee is Billplz's RM1.25 per bank transfer (Basic plan, as quoted in a 2026 comparison; confirm before launch).
""")
code("""
sc = pd.DataFrame([dict(case="low", rate=.004, gift=20), dict(case="middle", rate=.008, gift=30), dict(case="benchmark rate", rate=.016, gift=30)]).set_index("case")
sc["gifts"] = 1000 * sc.rate; sc["raised_RM"] = sc.gifts * sc.gift; sc["gateway_RM"] = sc.gifts * 1.25; sc["hosting_RM"] = 0.0; sc["inference_RM"] = 0.0
sc["reaches_animals_RM"] = sc.raised_RM - sc.gateway_RM; sc["cost_%"] = 100 * sc.gateway_RM / sc.raised_RM; display(sc.round(3))
OUT["money"] = sc.round(3).reset_index().to_dict("records")
OUT["meta"] = {"listings": len(pf), "rescuers": int(pf.group.nunique()), "stays": len(ep), "test_stays": len(te), "date_forecasts": len(b), "trees": allm.n, "model_kb": round(os.path.getsize("model.json") / 1024)}
json.dump(OUT, open("metrics.json", "w"), indent=1, default=float); print(f"done in {time.time() - T0:.0f} s")
""")
md("""
## 12. Limits
- The listings are historical. Adoption pace today may differ; the two pace numbers are meant as a correction, but section 5 cannot show that they work.
- Actual bills are computed from bands, so an adoption at day 35 and one at day 85 count the same. All methods share this error.
- The track-record test has no dates: past and future halves come from the same period.
- Run-out dates are tested on one US shelter with pretend rescuers, not in Malaysia.
- Waits after day 90 follow Austin's shape.
- The forecast covers animals already in care, not new arrivals.
- Whether a dated goal raises more than a plain button is untested. It needs a live A/B test.

Code: MIT. Text: CC BY 4.0. PetFinder.my data: competition rules, not redistributed. Austin data: Public Domain.
""")
nb = nbf.v4.new_notebook(cells=C); nb.metadata["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
nbf.write(nb, "notebook/long-wait-fund.ipynb")

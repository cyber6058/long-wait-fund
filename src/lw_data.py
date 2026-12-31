"""Data layer for the Long Wait Fund. Code: MIT licence. Every source is turned into one table ("episodes"):

  start      day the episode begins (NaT when the source has no dates)
  days       days in care until the animal left, or until we stopped watching
  event      1 = left care, 0 = still waiting when observation ended
  group      unit that must not straddle a train/test split
  + the listing fields in FIELDS, all things a rescuer can type in a form

Swapping the source means writing one adapter; nothing downstream changes.
"""
import os
import numpy as np
import pandas as pd

AUSTIN_IN = "https://data.austintexas.gov/resource/wter-evkm.csv?$limit=200000&$order=datetime"
AUSTIN_OUT = "https://data.austintexas.gov/resource/9t4d-g238.csv?$limit=200000&$order=datetime"
AUSTIN_END = pd.Timestamp("2025-05-05")

LEVELS = {
    "species": ["dog", "cat"],
    "sex": ["female", "male", "unknown"],
    "fixed": ["yes", "no", "unknown"],
    "breed": ["mixed_or_local", "pit_type", "retriever", "shepherd_herding", "small_toy",
              "hound", "husky_working", "other_purebred"],
    "coat": ["black", "white", "brown_tan", "grey", "orange", "patterned"],
    "health": ["healthy", "sick_or_injured"],
}
YNU = ["yes", "no", "unknown"]
# What each source can tell us. Numbers first, then choices; the web form is built from this list.
AUSTIN = {"num": ["age_months"], "levels": {**LEVELS, "source": ["stray", "surrendered", "other"]}}
PETFINDER = {"num": ["age_months", "photos", "quantity"],
             "levels": {**LEVELS, "size": ["small", "medium", "large"], "fur": ["short", "medium", "long"],
                        "vaccinated": YNU, "dewormed": YNU}}


def columns(schema):
    return schema["num"] + [f"{f}={v}" for f, lv in schema["levels"].items() for v in lv] + ["period"]


_UNIT = {"day": 1 / 30.4, "week": 7 / 30.4, "month": 1.0, "year": 12.0}


def _age_months(s):
    parts = s.fillna("").str.extract(r"(-?\d+)\s+(day|week|month|year)")
    return (parts[0].astype(float) * parts[1].map(_UNIT)).clip(lower=0)


def _breed(b, species):
    b = b.fillna("").str.lower()
    out = pd.Series("mixed_or_local", index=b.index)
    rules = [
        ("other_purebred", r"."),
        ("mixed_or_local", r"mix|domestic|black mouth cur"),
        ("small_toy", r"chihuahua|dachshund|yorkshire|shih tzu|maltese|pomeranian|poodle|pug|miniature|toy|rat terrier|jack russell|cairn"),
        ("hound", r"hound|beagle|catahoula|pointer|coonhound"),
        ("husky_working", r"husky|malamute|rottweiler|boxer|great dane|mastiff|pyrenees|doberman"),
        ("shepherd_herding", r"shepherd|collie|cattle dog|heeler|kelpie|corgi"),
        ("retriever", r"retriever"),
        ("pit_type", r"pit bull|staffordshire|bulldog"),
    ]
    for name, rx in rules:
        out[b.str.contains(rx, regex=True)] = name
    cat = species.eq("cat")
    out[cat] = np.where(b[cat].str.contains("domestic|mix|tabby|tortoise|calico|tuxedo|torbie"), "mixed_or_local", "other_purebred")
    return out


def _coat(c):
    c = c.fillna("").str.lower()
    first = c.str.split("/").str[0]
    out = pd.Series("patterned", index=c.index)
    for name, rx in [("brown_tan", "brown|tan|chocolate|fawn|buff|cream|sable|red|yellow|gold|liver|apricot|seal|lynx"),
                     ("grey", "blue|gray|grey|silver|lilac"), ("orange", "orange"),
                     ("white", "^white"), ("black", "^black")]:
        out[first.str.contains(rx)] = name
    out[c.str.contains("tabby|tortie|calico|torbie|brindle|merle|tricolor|tick|point")] = "patterned"
    out[c.str.contains("orange") & ~c.str.contains("tortie|calico|torbie")] = "orange"
    return out


def austin_from_raw(intakes, outcomes):
    i, o = intakes.copy(), outcomes.copy()
    for d in (i, o):
        # some rows carry a UTC offset; keep the local wall time
        d["datetime"] = pd.to_datetime(d["datetime"].str[:19]).astype("datetime64[ns]")
    i = i[i.animal_type.isin(["Dog", "Cat"])].drop_duplicates(["animal_id", "datetime"]).sort_values("datetime")
    o = o[["animal_id", "datetime", "outcome_type"]].drop_duplicates(["animal_id", "datetime"]).sort_values("datetime")
    i["next_in"] = i.groupby("animal_id")["datetime"].shift(-1)
    m = pd.merge_asof(i, o.rename(columns={"datetime": "out"}).assign(datetime=lambda d: d.out),
                      on="datetime", by="animal_id", direction="forward")
    # an exit recorded after the *next* arrival belongs to that later stay: the record is broken
    broken = m.next_in.notna() & (m.out.isna() | (m.out > m.next_in))
    m = m[~broken].copy()
    m["event"] = m.out.notna().astype(int)
    m["days"] = (m.out.fillna(AUSTIN_END) - m.datetime).dt.total_seconds() / 86400
    sp = m.animal_type.str.lower()
    sex = m.sex_upon_intake.fillna("Unknown")
    cond = m.intake_condition.fillna("Normal").str.lower()
    out = pd.DataFrame({
        "start": m.datetime.dt.floor("min"), "days": m.days.round(3), "event": m.event,
        "exit": m.outcome_type.fillna("Still in care"), "group": pd.factorize(m.animal_id)[0],
        "species": sp, "age_months": _age_months(m.age_upon_intake).round(2),
        "sex": np.select([sex.str.contains("Female"), sex.str.contains("Male")], ["female", "male"], "unknown"),
        "fixed": np.select([sex.str.contains("Spayed|Neutered"), sex.str.contains("Intact")], ["yes", "no"], "unknown"),
        "breed": _breed(m.breed, sp), "coat": _coat(m.color),
        "source": m.intake_type.map({"Stray": "stray", "Owner Surrender": "surrendered"}).fillna("other"),
        "health": np.where(cond.isin(["normal", "nursing", "neonatal", "aged", "behavior", "other", "unknown", "space"]),
                           "healthy", "sick_or_injured"),
    })
    # never seen leaving, yet arrived over two years before the extract ends: a lost record, not a wait
    lost = out.event.eq(0) & out.days.gt(730)
    out = out[(out.days >= 0) & out.age_months.notna() & ~lost]
    return out.reset_index(drop=True)


def petfinder_from_csv(path):
    """Official starter data (Adoption Prediction train.csv). AdoptionSpeed is a waiting time recorded
    in bands: 0 = same day, 1 = 1-7, 2 = 8-30, 3 = 31-90 days, 4 = not adopted after 100 days."""
    d = pd.read_csv(path)
    lab = [f for f in _walk(os.path.dirname(path), os.path.dirname(os.path.dirname(path))) if "breed" in os.path.basename(f).lower()]
    names = pd.read_csv(lab[0]).drop_duplicates("BreedID").set_index("BreedID").BreedName
    sp = d.Type.map({1: "dog", 2: "cat"})
    raw = d.Breed1.map(names).fillna("Mixed Breed")
    raw = raw.mask(d.Breed2.fillna(0).gt(0) & sp.eq("dog"), raw + " Mix")
    # an adoption is placed at the middle of its band; class 4 is "still waiting" at day 90
    lo, hi = np.array([0, 1, 8, 31, 90]), np.array([1, 8, 31, 90, 90])
    k = d.AdoptionSpeed.astype(int).to_numpy()
    coat = d.Color1.map({1: "black", 2: "brown_tan", 3: "orange", 4: "orange", 5: "brown_tan", 6: "grey", 7: "white"})
    ynu = lambda c: d[c].map({1: "yes", 2: "no"}).fillna("unknown")
    return pd.DataFrame({
        "days": (lo[k] + hi[k]) / 2, "event": (k < 4).astype(int), "speed": k, "group": pd.factorize(d.RescuerID)[0],
        "age_months": d.Age.astype(float), "photos": d.PhotoAmt.astype(float), "quantity": d.Quantity.astype(float),
        "species": sp, "sex": d.Gender.map({1: "male", 2: "female"}).fillna("unknown"), "fixed": ynu("Sterilized"),
        "breed": _breed(raw, sp), "coat": coat.where(d.Color2.eq(0), "patterned"),
        "health": np.where(d.Health.eq(1), "healthy", "sick_or_injured"),
        "size": d.MaturitySize.map({1: "small", 2: "medium"}).fillna("large"), "fur": d.FurLength.map({1: "short", 2: "medium"}).fillna("long"),
        "vaccinated": ynu("Vaccinated"), "dewormed": ynu("Dewormed"),
    })


def _walk(*roots):
    """CSV files under the roots, without opening the folders that hold 170,000 images and JSON files."""
    for root in filter(None, roots):
        for top, dirs, files in os.walk(root):
            dirs[:] = [x for x in dirs if not any(w in x.lower() for w in ("image", "metadata", "sentiment", "pawpularity"))]
            yield from (os.path.join(top, f) for f in files if f.lower().endswith(".csv") or f.endswith(".csv.gz"))


ROOTS = ("/kaggle/input", os.environ.get("LONGWAIT_DATA"), "data")


def load_petfinder():
    for f in _walk(*ROOTS):
        if os.path.basename(f) == "train.csv":
            with open(f, encoding="utf8") as h:
                if "AdoptionSpeed" in h.readline():
                    return petfinder_from_csv(f)
    raise FileNotFoundError("Attach the competition data (petfinder-ai-fur-good) under Input, then run again.")


def load_austin():
    """Prepared file if attached or cached, otherwise the city's open-data API. Never synthetic."""
    for f in _walk(*ROOTS):
        if os.path.basename(f).startswith("austin_episodes.csv"):
            return pd.read_csv(f, parse_dates=["start"]), os.path.basename(f)
    raw = ["data/raw/austin_intakes.csv", "data/raw/austin_outcomes.csv"]
    src = raw if all(map(os.path.exists, raw)) else [AUSTIN_IN, AUSTIN_OUT]
    return austin_from_raw(*(pd.read_csv(u, low_memory=False) for u in src)), "City of Austin open data"


def check(ep, schema):
    """Fail loudly instead of training on a bad table."""
    assert ep.days.ge(0).all() and ep.event.isin([0, 1]).all()
    assert ep.age_months.between(0, 400).all(), "age out of range"
    for f, lv in schema["levels"].items():
        bad = set(ep[f]) - set(lv)
        assert not bad, f"{f}: unexpected levels {bad}"
    return ep

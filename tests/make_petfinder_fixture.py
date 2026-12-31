"""SYNTHETIC rows in the official column layout. Only for testing that the adapter runs. Never reported as a result."""
import numpy as np, pandas as pd
r = np.random.default_rng(0); n = 3000
d = pd.DataFrame({"Type": r.integers(1, 3, n), "Name": "x", "Age": r.geometric(.1, n) - 1, "Breed1": r.choice([307, 266, 141], n), "Breed2": r.choice([0, 307], n),
  "Gender": r.integers(1, 4, n), "Color1": r.integers(1, 8, n), "Color2": 0, "Color3": r.choice([0, 0, 0, 7], n), "MaturitySize": 2, "FurLength": 1, "Vaccinated": 1,
  "Dewormed": 1, "Sterilized": r.integers(1, 4, n), "Health": r.choice([1, 1, 1, 2], n), "Quantity": 1, "Fee": 0, "State": 41326,
  "RescuerID": r.integers(0, 600, n).astype(str), "VideoAmt": 0, "Description": "synthetic", "PetID": np.arange(n).astype(str), "PhotoAmt": r.integers(0, 6, n).astype(float)})
d["AdoptionSpeed"] = np.clip(np.round(r.normal(2 + (d.Age > 12) * .7, 1.1)), 0, 4).astype(int)
d.to_csv("tests/petfinder_fixture/train.csv", index=False)
pd.DataFrame({"BreedID": [307, 266, 141], "Type": [1, 2, 1], "BreedName": ["Mixed Breed", "Domestic Short Hair", "Labrador Retriever"]}).to_csv("tests/petfinder_fixture/BreedLabels.csv", index=False)

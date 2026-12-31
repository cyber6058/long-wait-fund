# Data

## austin_episodes.csv.gz (included)

163,325 dog and cat stays at Austin Animal Center, October 2013 to May 2025, one row per stay. Built by `src/lw_data.py` from two datasets:

- Austin Animal Services. *Austin Animal Center Intakes (10/01/2013 to 05/05/2025)* [Data set]. City of Austin, Texas Open Data Portal. https://data.austintexas.gov/d/wter-evkm
- Austin Animal Services. *Austin Animal Center Outcomes (10/01/2013 to 05/05/2025)* [Data set]. City of Austin, Texas Open Data Portal. https://data.austintexas.gov/d/9t4d-g238

**Licence: Public Domain.** Both datasets carry that licence in their metadata, and the [portal's terms of use](https://data.austintexas.gov/stories/s/ranj-cccq) offer the data free and without restriction (checked 31 December 2026). The city asks for credit, forbids re-identifying people, gives no warranty, and reserves the right to ask that a display or distribution stop.

Changes made: arrivals joined to the next exit; animal IDs, names and found locations removed; breeds, coats and conditions grouped; broken records dropped.

## PetFinder.my Adoption Prediction (not included)

Competition data. It may not be redistributed, so it is not in this repository. Join the [competition](https://www.kaggle.com/competitions/petfinder-ai-fur-good), download `train.csv` and `BreedLabels.csv`, and put them in `data/kaggle-official/`, which git ignores.

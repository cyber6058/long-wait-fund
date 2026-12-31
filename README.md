# The Long Wait Fund 《久等的牠》

**Know the day a rescuer's food money ends. Feed the animals still waiting after it.**
算出救援者的飼料錢哪一天用完，讓捐款先餵那天之後還在等家的動物。

**Try it: https://cyber6058.github.io/long-wait-fund/** · **[Watch the demo (2:46)](https://youtu.be/S1hZaB_oQaE)**

![Bowls paid by the rescuer, by gifts, and not yet paid](submission/media/cover.png)

An entry for the Kaggle hackathon [PetFinder.my: AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good). It is not an official PetFinder.my service. The rescuers, animals and sponsor in the demo are invented, and payments, payouts, refunds and rescuer verification are simulated.

## What it does

- **Rescuers** list their animals and cash. They get the date the food money runs out, a likely range, a goal, and a message to share.
- **Donors** see one row of bowls per animal and choose an amount. The gift feeds the longest expected wait first, from the day the money ends.
- **When an animal goes home**, its unused food days move to the next longest wait.
- **PetFinder.my staff** would see who runs out first, control the sponsor match, and review gifts held for a check.

The site is static. The model is a 105 KB file that runs in the visitor's browser, so there is no server, API key or inference cost. A rescuer's list stays in their browser.

## How well it works

Tested on real PetFinder.my rescuers, five folds, with no rescuer in both training and test:

| Method | AUC, waits over 30 days | Error in 90-day food bill, 507 rescuers |
|---|---|---|
| Assume everyone stays | – | 109.3% |
| Average waiting curve | 0.500 | 35.1% |
| Table by species and age | 0.600 | 32.6% |
| Linear model | 0.670 | 30.1% |
| **Boosted trees (this site)** | **0.688** | **28.4%** |

Run-out dates were tested on Austin shelter records. For rescuers whose animals are alike, 70% landed within seven days (average curve: 61%). For a mixed group the model does no better than the average curve. These are the results of the Kaggle run that produced the model on the site; other package versions move them by a few tenths of a point. More results, error analysis and limits are in the [notebook](notebook/long-wait-fund.ipynb) and the [writeup](submission/writeup.md).

## Run it

```sh
python src/serve.py            # site at http://127.0.0.1:8148
node --test tests/run.mjs      # Node 22 or later
```

Retrain (needs the competition data, see [data/README.md](data/README.md)):

```sh
python -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip
.venv/bin/python src/build_notebook.py           # write the notebook from src/
.venv/bin/python src/run_notebook.py             # run it, update site/model.json and site/metrics.json
```

On Kaggle, import the notebook, attach the competition data, and either attach `data/austin_episodes.csv.gz` as a dataset or turn the internet on.

| Folder | Contents |
|---|---|
| `site/` | The website, ready for any static host |
| `src/` | Data adapters, model, evaluation, notebook builder, screenshot script |
| `tests/` | Tests. The files in `petfinder_fixture/` and `fixtures.json` are randomly generated, not real listings |
| `notebook/` | The executed notebook |
| `submission/` | Writeup, cost table, images, video script and captions. The video itself is on YouTube |
| `src/video/` | Scripts that made the demo video: narration, screen recording, captions |
| `data/` | Austin shelter data and data notes |

## Data and licences

- **Code:** [MIT](LICENSE). **Text and images:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). **Fonts:** Gabarito and Atkinson Hyperlegible Next, SIL OFL 1.1, licences in `site/fonts/`.
- **PetFinder.my listings:** used under the competition rules and **not redistributed**. `site/model.json` holds tree weights and summary statistics only, `site/metrics.json` holds summary results only, and neither contains a listing.
- **Austin Animal Center records:** public domain, credit to Austin Animal Services, City of Austin. Details in [data/README.md](data/README.md).

- **Video narration:** a synthetic voice, `af_heart` from [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), run offline with [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT). No real person is speaking.

Built with help from Claude, an AI coding assistant.

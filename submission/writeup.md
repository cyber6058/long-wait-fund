# The Long Wait Fund

**Know the day a rescuer's food money ends. Feed the animals still waiting after it.**

## The problem

Many rescuers on PetFinder.my pay for food out of their own pockets. When they ask for help, the appeal is a photo and a "Donate" button. It does not say how much is needed, by when, or for whom. The rescuer often cannot say either, because the bill depends on who gets adopted next week.

## What it is

The Long Wait Fund is a website that forecasts how long each animal will wait, adds up the food, and turns that into one sentence a donor can act on:

> *Tepi Sungai Dogs can feed 12 dogs until 11 January.*

Gifts pay for the days after that date. The longest expected wait is fed first.

1. **A rescuer** types in or uploads their list, their cash, and two numbers about their own pace. They get a run-out date with a likely range, a goal, and a message to share.
2. **A donor** sees a chart with one bowl per animal for every two days. Blue bowls are paid by the rescuer, white ones are not paid. Choosing RM 30 fills specific bowls yellow before they pay.
3. **When an animal goes home**, its unused days move to the next longest wait. No gift is stuck on an animal that no longer needs it.
4. **PetFinder.my** sees every rescuer in order of who runs out first, controls the sponsor match, and reviews gifts on hold.

Everything can be tried with new inputs at [cyber6058.github.io/long-wait-fund](https://cyber6058.github.io/long-wait-fund/) ([2:46 video](https://youtu.be/S1hZaB_oQaE), [code](https://github.com/cyber6058/long-wait-fund), [notebook](https://www.kaggle.com/code/cyber6058/the-long-wait-fund)). This is a contest entry, not an official PetFinder.my service. All animals in the demo are invented, and their portraits are drawn from their listing fields.

## Who pays, and how money moves

| Payer | Why they pay | Where it goes |
|---|---|---|
| Donors, once or monthly | A dated gap and a named animal | The rescuer's food |
| Sponsor, such as a pet food brand | Doubles gifts to verified rescuers, up to a set pot | The rescuer's food |
| Donors who tick a box | An optional 5%, off by default | PetFinder.my's running costs |

In a live version a licensed payment company takes the payment (online banking, card or e-wallet), holds it, and pays verified rescuers weekly. The site never holds money or card details.

**Simulated in this demo:** payments, monthly repeats, sponsor money, payouts, refunds and rescuer verification. Each is labelled on the page. **Real:** the model, the forecast, the allocation, the rollover and the checks on gifts.

## The model

`AdoptionSpeed` is a waiting time in bands, and its last band means "not adopted when we stopped looking". We treat it as a survival problem. The wait is cut into periods, each with its own daily chance of adoption, learned by gradient-boosted trees from 13 listing fields a rescuer can type in. Animals still waiting count as exactly that.

From the curves we get the chance each animal still needs food on each future day, the expected bill, its spread, and the date cash runs out. The website runs the same trees in the browser. JavaScript and Python agree to within 0.004 care-days on 200 random test animals.

**Validation is by rescuer:** five folds, and no rescuer appears in both training and test. Data: 14,993 PetFinder.my listings from 5,595 rescuers.

| Method | AUC, waits over 30 days | 90-day food bill error, 507 real rescuers |
|---|---|---|
| Assume everyone stays | – | 109% |
| Average waiting curve | 0.50 | 35.1% |
| Table by species and age | 0.60 | 32.6% |
| Linear model, same fields | 0.67 | 30.1% |
| **Boosted trees** | **0.69** | **28.4%** |

The trees beat the average curve by 4.6 to 8.7 points and the linear model by 0.8 to 2.5 (95% intervals over rescuers).

**Rescuers differ.** Some rehome much faster than others with similar animals, so we ask how many left in the last 90 days. On 200 rescuers with at least ten listings, forecasting one half from the other half's record, bill error went from 26.1% to 23.6%. The 95% interval for that change runs from −5.6 to +1.4 points, so it may be chance, and the two boxes on the form are optional. Our first version of this test showed a much larger gain. It had put litter mates on both sides, so we fixed it and report the smaller number.

**Dates.** PetFinder.my's data has no calendar, so we tested run-out dates on 163,325 public-domain stays at Austin's city shelter: trained to June 2021, tested on July 2022 to May 2025. For rescuers whose animals are alike, 70% of dates landed within seven days, against 61% for an average curve and 40% for assuming everyone stays. For a mixed group, the average curve does as well as our trees (72%).

**Where it is wrong.** For one animal the typical miss is four weeks out of 90 days, so we never show an adoption date. Waits are underestimated by six days for rescuers with a single listing. Rescuers' bills spread 1.6 times wider than independent animals would, so the range on the page is widened to match. Waits past day 90 borrow their shape from Austin and cannot be checked on PetFinder.my data.

## Safeguards

- **Gifts are held before any food is paid** if they arrive in bursts, look like stolen cards being tested, exceed RM 5,000, or send over RM 200 to an unverified rescuer. In the built-in attack, 20 small gifts from 20 devices in one second, 15 are held. The first five pass because the pattern does not show yet. These are fixed rules, not a trained fraud model, and a live version would run them on the server.
- **Rescuers could exaggerate.** Claiming an animal is ten years old adds 14 days to a 90-day forecast on average, and claiming no photos adds 22. The site marks such claims for proof. No animal can be funded more than 60 days past the rescuer's own cash.
- Lists are checked for duplicates, impossible ages and broken files. A rescuer's list stays in their browser.

## Cost against funds raised, per 1,000 monthly visitors

| | Low | Middle | Benchmark rate |
|---|---|---|---|
| Visitors who give | 0.4% | 0.8% | 1.6% |
| Average gift | RM 20 | RM 30 | RM 30 |
| **Raised** | **RM 80** | **RM 240** | **RM 480** |
| Bank transfer fees, RM 1.25 each | RM 5 | RM 10 | RM 20 |
| Model inference | RM 0 | RM 0 | RM 0 |
| Static hosting | RM 0 | RM 0 | RM 0 |
| **Reaches rescuers** | **RM 75** | **RM 230** | **RM 460** |

These are estimates; no real gift has been taken. The 1.6% comes from M+R Benchmarks 2026, mostly large US nonprofits, so we plan on half. Sponsor matching is not counted. The whole site is about 270 KB and the model 105 KB, which free static hosting covers well beyond this traffic. A live gift ledger would need a small server; we allow a flat RM 25 a month for it in total, not per 1,000 visitors.

## Limits

The listings are historical and adoption pace may have changed. The forecast covers animals already in care, not new arrivals. We have not tested whether a dated goal raises more than a plain button. The first thing to do after launch is an A/B test: half of appeals with the date, half without, compared on ringgit per visitor.

## Running it

Copy the static files to any host. To retrain on fresh listings, attach a new `train.csv` and run the notebook, which takes about a minute on Kaggle and writes the model file the site loads. No private framework, paid API or GPU is used.

**Credits.** Listing data: PetFinder.my Adoption Prediction, used under the competition rules. No rows are redistributed; the site carries tree weights and summary statistics only. Shelter data: City of Austin, public domain. Fonts: Gabarito and Atkinson Hyperlegible Next, SIL OFL. Code: MIT. This text: CC BY 4.0. Built with help from Claude, an AI coding assistant.

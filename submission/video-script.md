# Demo video: script as recorded (2:46, limit 3:00)

Video: https://youtu.be/S1hZaB_oQaE. Captions and thumbnail are in `submission/video/`. Recorded from the public site on 31 December 2026, so dates on screen count from that day.
Voice: synthetic, Kokoro-82M `af_heart` (Apache 2.0). A strip below the picture says throughout that animals, payments and sponsor are made up, and a red label marks simulated steps and estimates.

| Time | On screen | Narration |
|---|---|---|
| 0:00 | Animated card: blue bowls, then the red line | Many pet rescuers in Malaysia pay for food out of their own pocket. When that money runs out, their animals are still waiting for homes. |
| 0:09 | Same card: name, promise, yellow bowls | The Long Wait Fund forecasts the day the money ends. Then donors feed the animals who will still be waiting after it. |
| 0:16 | Same card: three steps | Three steps. A rescuer lists their animals. A donor fills bowls. When one goes home, its unused food moves to the next. |
| 0:26 | Give page, live site | Here is a made-up rescuer with twelve dogs. Each row is a dog. Each bowl is two days of food. Blue is paid by the rescuer. White is not paid yet. Bowls shrink as a dog is more likely to have found a home. |
| 0:42 | Give page: choose RM 60 | I choose sixty ringgit, and a made-up sponsor doubles it. The yellow bowls show who gets fed, starting on the day the money ends. The longest wait comes first. |
| 0:54 | Simulated payment and receipt | Payment is simulated, so no money moves. The receipt names each dog, and the days my gift pays for. |
| 1:04 | For PetFinder.my: Mark as went home | Now Hitam is adopted. Its unused days go to the next dogs in line, so no gift gets stuck. |
| 1:14 | Try a bot attack | If a bot sends a burst of tiny gifts, most are held before any food is paid. |
| 1:21 | For rescuers: type in Lucky | Rescuers can type in any animal. This is Lucky, nine years old, and one hundred and twenty days in care. The forecast is worked out on the spot, in the browser. |
| 1:34 | Example list, date, range, message | With a whole list and the cash in hand, they get a date, a likely range, and a message to share. |
| 1:43 | How well it works: food bill table | Does it work? We trained on fifteen thousand past PetFinder listings, and tested on five hundred and seven real rescuers the model had never seen. Assume every animal stays, and the food bill is off by one hundred and nine percent. A simple average is off by thirty-five. Our model, twenty-eight. |
| 2:05 | How well it works: date table | It has limits. For a mixed group, a simple average predicts the date just as well. Our model helps when the animals are alike. |
| 2:15 | Card: who pays, and for what | Donors pay for the food, and a pet food brand could match them. An optional five percent helps run the site. |
| 2:23 | Cost calculator | The model runs in the visitor's browser, so forecasts cost nothing to serve. We estimate two hundred and forty ringgit raised per thousand visitors, and ten ringgit in bank fees. |
| 2:37 | Closing card | The Long Wait Fund. Know the day the money ends. Feed the ones still waiting. |

**To make it again:** `pip install kokoro-onnx soundfile imageio-ffmpeg`, put `kokoro.onnx` and `voices.bin` (kokoro-onnx release model-files-v1.0) in `build/tts/`, then run `src/video/voice.py`, `node src/video/record.mjs`, `src/video/compose.py` and `node src/video/thumb.mjs`.

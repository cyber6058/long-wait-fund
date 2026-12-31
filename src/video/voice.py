"""Narration, offline. Kokoro-82M (Apache 2.0) through kokoro-onnx. Writes one wav per sentence and durations.json."""
import json, os, sys
import numpy as np, onnxruntime as ort, soundfile as sf
from kokoro_onnx import Kokoro
S = json.load(open("src/video/script.json", encoding="utf8")); out = "build/video/voice"; os.makedirs(out, exist_ok=True)
so = ort.SessionOptions(); so.intra_op_num_threads = 6; so.enable_cpu_mem_arena = False
k = Kokoro.from_session(ort.InferenceSession("build/tts/kokoro.onnx", so, providers=["CPUExecutionProvider"]), "build/tts/voices.bin")
def spoken(t):
    for a, b in SOUND.items(): t = t.replace(a, b)
    return t
only = sys.argv[1:]; D = {}
SOUND = {"ringgit": "ring git", "Hitam": "Hee-tom"}  # the English voice says "rinjit" otherwise
for sc in S["scenes"]:
    for i, t in enumerate(sc["say"]):
        p = f"{out}/{sc['id']}-{i}.wav"
        if not only or sc["id"] in only or not os.path.exists(p):
            a, sr = k.create(spoken(t), voice=S["voice"], speed=S["speed"], lang="en-us"); on = np.flatnonzero(np.abs(a) > .01)
            sf.write(p, a[max(0, on[0] - 480):on[-1] + 1900], sr)
        D[f"{sc['id']}-{i}"] = round(sf.info(p).duration, 3)
json.dump(D, open("build/video/durations.json", "w"), indent=1)
print({s["id"]: round(sum(v for q, v in D.items() if q.startswith(s["id"] + "-")), 1) for s in S["scenes"]}, "speech", round(sum(D.values()), 1), "s")

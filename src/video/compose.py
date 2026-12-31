"""Joins the recorded frames, narration and captions with one fast encode. --check writes the captions and audio only."""
import json, re, subprocess, sys
import numpy as np, soundfile as sf, imageio_ffmpeg
B, OUT = "build/video/", "submission/video/long-wait-fund-demo"
T = json.load(open(B + "timeline.json", encoding="utf8")); R = json.load(open(B + "frames.json"))
NUM = [("five hundred and seven", "507"), ("fifteen thousand", "15,000"), ("one hundred and nine percent", "109%"), ("one hundred and twenty", "120"), ("two hundred and forty ringgit", "RM 240"), ("sixty ringgit", "RM 60"), ("ten ringgit", "RM 10"), ("per thousand", "per 1,000"), ("thirty-five", "35%"), ("twenty-eight", "28%"), ("five percent", "5%"), ("PetFinder listings", "PetFinder.my listings")]
def show(t):
    for a, b in NUM: t = t.replace(a, b)
    return t
cues = []
for s in T["say"]:   # long sentences become two captions, cut at the comma nearest the middle
    t, a, b = show(s["text"]), s["start"], s["end"]; cut = [m.end() for m in re.finditer(r"[,.] (?!000)", t) if 18 < m.end() < len(t) - 18]
    if len(t) > 88 and cut:
        c = min(cut, key=lambda x: abs(x - len(t) / 2)); mid = a + (b - a) * c / len(t); cues += [(a, mid, t[:c].strip()), (mid, b + .25, t[c:].strip())]
    else: cues.append((a, b + .25, t))
cues = [(a, min(b, cues[i + 1][0]) if i + 1 < len(cues) else b, t) for i, (a, b, t) in enumerate(cues)]
clock = lambda x, sep: f"{int(x // 3600):02d}:{int(x // 60) % 60:02d}:{int(x) % 60:02d}{sep}{int(round(x % 1 * 1000)) % 1000:03d}"
srt = "\n".join(f"{i}\n{clock(a, ',')} --> {clock(b, ',')}\n{t}\n" for i, (a, b, t) in enumerate(cues, 1)); open(OUT + ".srt", "w", encoding="utf8", newline="\n").write(srt)
SC = {n: (a, b) for n, a, b in T["scenes"]}; TAG = {"give": "SIMULATED SPONSOR", "pay": "SIMULATED PAYMENT", "home": "SIMULATED", "bot": "SIMULATED ATTACK", "money": "SIMULATED IN DEMO", "cost": "ESTIMATES"}; tags = [(*SC[k], v) for k, v in TAG.items()]
ass = lambda x: f"{int(x // 3600)}:{int(x // 60) % 60:02d}:{x % 60:05.2f}"
open(B + "cap.ass", "w", encoding="utf8").write("[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\n"
  "Style: C,Segoe UI Semibold,46,&H00FFFFFF,&H00000000,0,1,0,0,5,330,330,0\nStyle: N,Segoe UI,21,&H00DCC7B9,&H00000000,0,1,0,0,4,36,0,0\nStyle: T,Segoe UI Semibold,25,&H00FFFFFF,&H001E28C8,0,3,9,0,6,0,40,0\n[Events]\nFormat: Layer, Start, End, Style, MarginL, MarginR, MarginV, Text\n"
  + f"Dialogue: 0,0:00:00.00,{ass(T['total'])},N,0,0,0,{{\\pos(36,1020)}}Contest demo. Animals,\\Npayments and sponsor\\Nare made up.\n" + "".join(f"Dialogue: 0,{ass(a)},{ass(b)},T,0,0,0,{{\\pos(1880,1019)}}{t}\n" for a, b, t in tags) + "".join(f"Dialogue: 0,{ass(a)},{ass(b)},C,0,0,0,{{\\pos(960,1019)}}{t}\n" for a, b, t in cues))
sr = 24000; mix = np.zeros(int((T["total"] + .2) * sr), "float32")
for s in T["say"]:
    a, r = sf.read(f"{B}voice/{s['id']}.wav", dtype="float32"); assert r == sr; k = int(s["start"] * sr); mix[k:k + len(a)] += a * (.075 / np.sqrt(np.mean(a[np.abs(a) > .01] ** 2)))
sf.write(B + "mix.wav", mix, sr); print("longest caption", max((len(t), t) for *_, t in cues), "peak", np.abs(mix).max())
fr = [(n, t - R["T0"]) for n, t in R["frames"]]; k = max([i for i, (_, t) in enumerate(fr) if t <= 0] or [0]); fr = fr[k:]; L = []
for i, (n, t) in enumerate(fr): e = fr[i + 1][1] if i + 1 < len(fr) else T["total"]; L.append(f"file 'frames/{n}'\nduration {max(.001, e - max(t, 0) if i else e):.4f}")
open(B + "list.txt", "w").write("\n".join(L) + f"\nfile 'frames/{fr[-1][0]}'\n")
if "--check" not in sys.argv:
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-v", "error", "-stats", "-f", "concat", "-i", B + "list.txt", "-i", B + "mix.wav", "-filter_complex",
        f"[0:v]fps=30,scale=1920:960:out_range=tv:out_color_matrix=bt709,pad=1920:1080:0:0:color=0x17233f,ass={B}cap.ass,format=yuv420p[v];[1:a]loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000[a]",
        "-map", "[v]", "-map", "[a]", "-t", str(round(T["total"], 2)), "-c:v", "libx264", "-preset", "veryfast", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-crf", "19", "-threads", "8", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-map_metadata", "-1", OUT + ".mp4"], check=True)

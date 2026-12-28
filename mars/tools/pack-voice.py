import json, os, subprocess, soundfile as sf, sys
clips = json.load(open("clips.json"))
os.makedirs("ogg", exist_ok=True)
index = {}; blob = bytearray(); total = 0.0; odd = []
for c in clips:
    wav = f"wav/{c['key']}.wav"; ogg = f"ogg/{c['key']}.ogg"
    if not os.path.exists(ogg) or os.path.getmtime(ogg) < os.path.getmtime(wav):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-c:a", "libopus", "-b:a", "32k", "-ac", "1", "-application", "voip", ogg], check=True)
    info = sf.info(wav); d = info.frames / info.samplerate
    data = open(ogg, "rb").read()
    index[c["key"]] = [len(blob), len(data), round(d, 3)]
    blob += data; total += d
    w = len(c["text"].split())
    if w >= 6 and not (0.28 <= d / w <= 0.75): odd.append((round(d / w, 2), c["text"][:60]))
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
open(f"{out}/lumi.pack", "wb").write(blob)
json.dump({"voice": "Kokoro v1.0, af_heart", "format": "ogg/opus", "clips": index}, open(f"{out}/lumi.json", "w"), separators=(",", ":"))
words = sum(len(c["text"].split()) for c in clips)
print("clips", len(index), "minutes", round(total / 60, 1), "MB", round(len(blob) / 1e6, 2), "wpm overall", round(words / total * 60))
print("odd pace:", odd[:12])
short = sorted((v[2], k) for k, v in index.items())[:14]
print("shortest:", short)

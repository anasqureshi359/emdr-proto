# Makes one WAV per clip in clips.json with the Kokoro voice. Safe to run again: finished clips are kept.
import json, os, re, sys, time
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

VOICE = os.environ.get("VOICE", "af_heart")
OUT = "wav"
os.makedirs(OUT, exist_ok=True)
clips = json.load(open("clips.json"))
k = Kokoro("kokoro-v1.0.onnx", "voices-v1.0.bin")
SR = 24000

def say_form(t):
    t = t.replace("\u2019", "'").replace("\u201c", "").replace("\u201d", "")
    t = t.replace("911", "nine one one").replace("988", "nine eight eight").replace("MARS", "Mars")
    t = t.replace("A or X", "A, or X,").replace("B or Y", "B, or Y,")
    return t

def trim(s, lead=0.03, tail=0.12):
    a = np.abs(s)
    idx = np.where(a > 0.01)[0]
    if len(idx) == 0:
        return s
    i0 = max(0, idx[0] - int(lead * SR)); i1 = min(len(s), idx[-1] + int(tail * SR))
    s = s[i0:i1].copy()
    n = int(0.008 * SR)
    s[:n] *= np.linspace(0, 1, n); s[-n:] *= np.linspace(1, 0, n)
    return s

def level(s):
    a = np.abs(s); v = s[a > 0.02]
    if len(v) < 200:
        return s
    rms = float(np.sqrt(np.mean(v ** 2)))
    g = min(2.2, max(0.5, 0.11 / rms))
    s = s * g
    p = float(np.abs(s).max())
    if p > 0.92:
        s = s * (0.92 / p)
    return s

def make(text):
    words = len(text.split())
    if words <= 3:                       # counting words and one-word cues: a little quicker and crisp
        s, sr = k.create(say_form(text), voice=VOICE, speed=0.8, lang="en-us")
        return level(trim(s))
    parts = [p for p in re.split(r"(?<=[.?!])\s+", text) if p.strip()]
    out = []
    for i, p in enumerate(parts):
        s, sr = k.create(say_form(p), voice=VOICE, speed=0.74, lang="en-us")
        out.append(trim(s, 0.03, 0.10))
        if i < len(parts) - 1:
            out.append(np.zeros(int(0.42 * SR), dtype=np.float32))
    return level(np.concatenate(out))

t0 = time.time(); done = 0; total = 0.0
for c in clips:
    path = f"{OUT}/{c['key']}.wav"
    if not os.path.exists(path):
        s = make(c["text"])
        sf.write(path + ".tmp.wav", s, SR, subtype="PCM_16"); os.replace(path + ".tmp.wav", path)
    done += 1
    if done % 10 == 0:
        print(done, len(clips), round(time.time() - t0), flush=True)
print("DONE", done, flush=True)

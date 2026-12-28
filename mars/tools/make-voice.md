# Making Lumi's voice

The voice is made ahead of time, one clip for each piece of spoken text, and packed into
`voice/lumi.pack` with its index `voice/lumi.json`. Nothing is generated while the app runs.

1. `node tools/list-clips.mjs > clips.json` lists every clip (257 for script version 20).
2. `python3 tools/make-voice.py` makes one WAV per clip with Kokoro v1.0 (`pip install kokoro-onnx soundfile`;
   the model files `kokoro-v1.0.onnx` and `voices-v1.0.bin` come from the kokoro-onnx releases on GitHub).
   Voice `af_heart`. Sentences are spoken at 0.74 speed with a 0.42 second pause between them, and
   one-word cues and counts at 0.8, which comes to about 140 words a minute. The script asks for
   about 120, so the pace is a setting to revisit by ear.
3. `python3 tools/pack-voice.py voice` encodes each clip as Opus (32 kbit/s, needs ffmpeg) and writes the pack.

To use recorded lines instead, record one file per clip in `clips.json`, named by its key, and run step 3.
The tests check that every clip a line can need is in the list.

// Writes the list of voice clips the script needs, for make-voice.py: node tools/list-clips.mjs > clips.json
import { allClips } from '../src/core/script.js';
console.log(JSON.stringify(allClips(), null, 1));

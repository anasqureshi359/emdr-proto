// Listening for spoken answers, where the browser offers it. Experimental: the Quest browser
// added speech recognition for web pages in version 158, and it has not been tried on the
// headset yet. Nothing that is heard is stored; the words go straight to the session and are dropped.

export function createSpeech({ onText, onState }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let wanted = false;
  let restarts = 0;
  const state = (s, detail) => { try { onState(s, detail); } catch (e) { /* ignore */ } };

  function start() {
    if (!SR) { state('unsupported'); return false; }
    wanted = true;
    if (rec) return true;
    try {
      rec = new SR();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = 'en-US';
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) { restarts = 0; onText(ev.results[i][0].transcript || ''); }
        }
      };
      rec.onerror = (ev) => {
        state('error', ev.error);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') wanted = false;
      };
      rec.onend = () => {
        rec = null;
        if (wanted && restarts < 40) { restarts += 1; setTimeout(start, 350); } else state('stopped');
      };
      rec.onstart = () => state('listening');
      rec.start();
      return true;
    } catch (e) {
      rec = null;
      state('error', String((e && e.message) || e));
      return false;
    }
  }

  function stop() {
    wanted = false;
    if (rec) { try { rec.stop(); } catch (e) { /* ignore */ } }
  }

  return { start, stop, supported: !!SR };
}

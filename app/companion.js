// FAE Companion loop (owner-approved direction, 2026-12-07):
// one orb, no buttons, no transcript. Start talking -> listening,
// stop -> thinking, she replies -> speaking, done -> idle and listening again.
// Browsers need one tap to turn the mic and sound on, so tapping the orb wakes her.
// After a few silent rounds she falls asleep to save battery; tap to wake.

export const MAX_SILENT_ROUNDS = 4;

export class Companion {
  constructor({ setState, recognizer, speak, stopSpeaking, unlock, think, onKick = () => {} }) {
    Object.assign(this, { setState, recognizer, speak, stopSpeaking, unlock, think, onKick });
    this.awake = false;
    this.silent = 0;
    this.busy = false;
    this.setState('asleep');
  }

  // Tap on the orb: wake (inside the tap, so mic + sound are allowed) or sleep.
  tap() {
    if (this.awake) return this.sleep();
    this.awake = true; this.silent = 0;
    this.unlock();
    this.setState('idle');
    this.listen();
  }

  sleep() {
    this.awake = false;
    this.stopSpeaking();
    this.recognizer.abort?.();
    this.setState('asleep');
  }

  listen() {
    if (!this.awake || this.busy) return;
    this.recognizer.start({
      onSpeechStart: () => this.setState('listening'),
      onSpeechEnd: () => this.setState('thinking'),
      onResult: (text) => { this.silent = 0; this.respond(text); },
      onSilence: () => {
        this.silent += 1;
        this.setState('idle');
        if (this.silent >= MAX_SILENT_ROUNDS) this.sleep(); else this.listen();
      },
      onError: (code) => this.fail(code),
    });
  }

  async respond(text) {
    this.busy = true;
    this.setState('thinking');
    const r = await this.think(text);
    this.busy = false;
    if (!this.awake) return;
    const words = r.ok ? r.reply : r.error;
    this.setState('speaking');
    const done = () => { if (!this.awake) return; this.setState('idle'); this.listen(); };
    const spoke = this.speak(words, { onEnd: done, onWord: () => this.onKick() });
    if (!spoke) done();
  }

  fail(code) {
    if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'unsupported') {
      this.awake = false;
      this.setState('quiet');
      this.speak(code === 'unsupported'
        ? "This browser can't hear me. Try opening me in Chrome."
        : 'I need the microphone to hear you. Allow it in your browser settings, then tap me.', {});
      return;
    }
    // network or other hiccup: rest a beat, then try again
    this.setState('quiet');
    this.silent += 1;
    if (this.silent >= MAX_SILENT_ROUNDS) { this.sleep(); return; }
    setTimeout(() => { if (this.awake) { this.setState('idle'); this.listen(); } }, 1500);
  }
}

// Adapter from the browser's SpeechRecognition to the callbacks above.
export function browserRecognizer(R, lang = 'en-US') {
  let current = null;
  return {
    supported: !!R,
    start(cb) {
      if (!R) { cb.onError('unsupported'); return; }
      const r = new R();
      current = r;
      r.lang = lang; r.interimResults = false; r.maxAlternatives = 1; r.continuous = false;
      let heard = '', errored = false;
      r.onspeechstart = () => cb.onSpeechStart();
      r.onspeechend = () => cb.onSpeechEnd();
      r.onresult = (e) => { heard = e.results?.[0]?.[0]?.transcript || ''; };
      r.onerror = (e) => {
        if (e.error === 'no-speech' || e.error === 'aborted') return;
        errored = true; cb.onError(e.error || 'error');
      };
      r.onend = () => {
        if (current !== r || errored) return;
        current = null;
        if (heard.trim()) cb.onResult(heard.trim()); else cb.onSilence();
      };
      try { r.start(); } catch { cb.onError('error'); }
    },
    abort() { const r = current; current = null; try { r?.abort(); } catch {} },
  };
}

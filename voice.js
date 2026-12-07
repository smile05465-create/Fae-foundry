// FAE voice (v1): talk to her with your voice, she answers out loud.
// Uses the browser's built-in speech tools: no keys, no new accounts, $0.
// Listening uses the browser's speech service; speaking uses the phone's voices.
// A more natural on-phone voice (Piper) is the planned upgrade.

export function recognitionClass(w = globalThis) {
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}
export function canListen(w = globalThis) { return !!recognitionClass(w); }
export function canSpeak(w = globalThis) { return !!(w.speechSynthesis && w.SpeechSynthesisUtterance); }

// Pick the most natural-sounding English voice the phone has.
export function pickVoice(voices = []) {
  const en = voices.filter((v) => /^en(-|_|$)/i.test(v.lang || ''));
  if (!en.length) return voices[0] || null;
  const score = (v) => {
    const n = (v.name || '').toLowerCase();
    let s = 0;
    if (/natural|neural|enhanced|premium|wavenet/.test(n)) s += 4;
    if (/google|samsung/.test(n)) s += 2;
    if (/female|woman|#female|sms|aria|jenny|samantha/.test(n)) s += 1;
    if (/en-us/i.test(v.lang)) s += 1;
    if (v.localService) s += 1;
    return s;
  };
  return [...en].sort((a, b) => score(b) - score(a))[0];
}

// Strip things that sound bad read aloud (emoji, markdown symbols).
export function speakable(text = '') {
  return text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[*_#`>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speak(text, { w = globalThis, onStart, onEnd, onWord } = {}) {
  if (!canSpeak(w)) { onEnd?.(); return false; }
  const say = speakable(text);
  if (!say) { onEnd?.(); return false; }
  w.speechSynthesis.cancel();
  const u = new w.SpeechSynthesisUtterance(say);
  const v = pickVoice(w.speechSynthesis.getVoices());
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
  u.rate = 1; u.pitch = 1.05;
  u.onstart = () => onStart?.();
  u.onboundary = () => onWord?.();
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  w.speechSynthesis.speak(u);
  return true;
}
// Android browsers only allow speech that starts from a tap. Call this inside the
// tap itself (before any waiting), so her later reply is allowed to play.
export function unlockSpeech(w = globalThis) {
  if (!canSpeak(w)) return false;
  try {
    const u = new w.SpeechSynthesisUtterance(' ');
    u.volume = 0;
    w.speechSynthesis.speak(u);
    w.speechSynthesis.getVoices();
    return true;
  } catch { return false; }
}
// Some phones load voices late; keep asking for them so the best one is ready.
export function warmVoices(w = globalThis) {
  if (!canSpeak(w)) return;
  w.speechSynthesis.getVoices();
  try { w.speechSynthesis.onvoiceschanged = () => w.speechSynthesis.getVoices(); } catch {}
}
export function stopSpeaking(w = globalThis) { if (canSpeak(w)) w.speechSynthesis.cancel(); }

// One listen: resolves with what you said, or rejects with a plain reason.
export function listenOnce({ w = globalThis, lang = 'en-US' } = {}) {
  const R = recognitionClass(w);
  if (!R) return Promise.reject(new Error('unsupported'));
  return new Promise((resolve, reject) => {
    const r = new R();
    r.lang = lang; r.interimResults = false; r.maxAlternatives = 1; r.continuous = false;
    let heard = '';
    r.onresult = (e) => { heard = e.results?.[0]?.[0]?.transcript || ''; };
    r.onerror = (e) => reject(new Error(e.error || 'error'));
    r.onend = () => (heard.trim() ? resolve(heard.trim()) : reject(new Error('no-speech')));
    try { r.start(); } catch (err) { reject(err); }
  });
}

export function listenErrorText(code) {
  switch (code) {
    case 'unsupported': return "This browser can't hear me yet. You can type instead.";
    case 'not-allowed': case 'service-not-allowed':
      return 'I need the microphone. Allow it when your browser asks, or in its site settings.';
    case 'no-speech': return "I didn't catch that. Tap and try again.";
    case 'network': return "I can't reach the speech service right now.";
    default: return 'Something went wrong listening. Tap and try again.';
  }
}

// The bot's voice. Uses the browser's built-in speech engine, picks the most natural
// Indian-English voice the device offers, and lip syncs by turning the same text into mouth shapes.
import { buildTrack, sampleTrack } from './visemes.js';

const STORE = 'mascot.voice';
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

function scoreVoice(v) {
  const name = v.name.toLowerCase();
  const lang = (v.lang || '').replace('_', '-').toLowerCase();
  let s = 0;
  if (lang === 'en-in') s += 100;
  else if (lang === 'hi-in') s += 55;
  else if (lang.endsWith('-in')) s += 35;
  else if (lang === 'en-gb') s += 12;
  else if (lang.startsWith('en')) s += 8;
  else s -= 60;
  // Cloud voices sound far more human than the older built-in ones.
  if (/natural|neural|online/.test(name)) s += 45;
  if (/neerja|heera|swara|aditi|raveena|kajal|ananya|priya|veena|lekha|sangeeta|isha|female/.test(name)) s += 25;
  if (/\b(ravi|hemant|prabhat|rishi|madhur)\b/.test(name)) s -= 10;
  if (name.includes('google')) s += 10;
  return s;
}

// Splits text into sentences, keeping [tags] with the sentence they sit in.
function sentences(text) {
  const parts = [];
  let current = '', depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    current += c;
    if (c === '[') depth++;
    else if (c === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && '.!?\n'.includes(c)) {
      const next = text[i + 1];
      if (next === undefined || /\s/.test(next)) {
        parts.push(current);
        current = '';
      }
    }
  }
  if (current.trim()) parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

// Removes [tags] and reports where each one was in the clean text.
export function stripTags(source) {
  const tags = [];
  let clean = '';
  let i = 0;
  while (i < source.length) {
    if (source[i] === '[') {
      const close = source.indexOf(']', i + 1);
      if (close > i) {
        const name = source.slice(i + 1, close).trim().toLowerCase();
        if (name) tags.push({ index: clean.length, name });
        i = close + 1;
        if (source[i] === ' ' && clean.endsWith(' ')) i++;
        continue;
      }
    }
    clean += source[i++];
  }
  const lead = clean.length - clean.trimStart().length;
  if (lead) tags.forEach((t) => { t.index = Math.max(0, t.index - lead); });
  return { text: clean.trim(), tags };
}

export class Speech {
  constructor() {
    this.synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
    this.voices = [];
    this.settings = { voiceURI: '', pitch: 1.3, rate: 1.0, muted: false };
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* first visit */ }

    // Read by the bot every frame.
    this.mouth = { open: 0, width: 0.5, active: false };
    this.speaking = false;

    this.queue = [];
    this.token = 0;
    this.line = null;        // the sentence being spoken
    this.onVoicesChanged = null;

    if (this.synth) {
      this.refreshVoices();
      this.synth.addEventListener?.('voiceschanged', () => this.refreshVoices());
    }
  }

  get supported() { return !!this.synth; }

  save() {
    try { localStorage.setItem(STORE, JSON.stringify(this.settings)); } catch { /* private mode */ }
  }

  refreshVoices() {
    const all = this.synth.getVoices();
    this.voices = all.filter((v) => /^(en|hi)/i.test(v.lang || '')).sort((a, b) => scoreVoice(b) - scoreVoice(a));
    if (!this.voices.length) this.voices = all.slice();
    this.onVoicesChanged?.();
  }

  get voice() {
    return this.voices.find((v) => v.voiceURI === this.settings.voiceURI) || this.voices[0] || null;
  }

  // True when the chosen voice has an Indian accent.
  get hasIndianVoice() {
    const v = this.voice;
    return !!v && /-in$/i.test((v.lang || '').replace('_', '-'));
  }

  set(key, value) {
    this.settings[key] = value;
    this.save();
    if (key === 'muted' && value && this.synth) this.synth.cancel();
  }

  // Must be called from a tap or click once, so mobile browsers allow speech afterwards.
  unlock() {
    if (!this.synth) return;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      this.synth.speak(u);
    } catch { /* nothing to unlock */ }
  }

  stop() {
    this.token++;
    this.queue = [];
    this.line = null;
    this.speaking = false;
    if (this.synth) this.synth.cancel();
  }

  // Speaks text. [tags] inside it are not spoken; they call onTag at that point in the sentence.
  speak(text, { onTag, onEnd, onWord } = {}) {
    this.stop();
    const token = this.token;
    this.queue = sentences(text).map((s, i) => ({ ...stripTags(s), index: i }));
    this.handlers = { onTag, onEnd, onWord };
    this.speaking = true;
    // A short breath after cancelling; some browsers drop a sentence queued in the same instant.
    setTimeout(() => this.next(token), 70);
  }

  next(token) {
    if (token !== this.token) return;
    const part = this.queue.shift();
    if (!part) {
      this.speaking = false;
      this.line = null;
      this.handlers?.onEnd?.();
      return;
    }
    if (!part.text) {
      part.tags.forEach((t) => this.handlers.onTag?.(t.name));
      this.next(token);
      return;
    }

    // A little melody: questions rise, exclamations get brighter and quicker, the rest alternate gently.
    const last = part.text.slice(-1);
    let pitch = this.settings.pitch, rate = this.settings.rate;
    if (last === '?') pitch *= 1.08;
    else if (last === '!') { pitch *= 1.06; rate *= 1.04; }
    else pitch *= part.index % 2 ? 0.97 : 1.02;

    const track = buildTrack(part.text, rate * 1.08);
    const line = { part, track, time: 0, cursor: { cursor: 0 }, nextTag: 0, nextWord: 0, running: false, audible: false, waiting: true, token };
    this.line = line;

    const finish = () => {
      if (token !== this.token || this.line !== line) return;
      clearTimeout(line.guard);
      // Anything the timeline did not reach yet.
      while (line.nextTag < part.tags.length) this.handlers.onTag?.(part.tags[line.nextTag++].name);
      this.line = null;
      setTimeout(() => this.next(token), 120);
    };
    line.finish = finish;

    const silent = () => { line.running = true; line.audible = false; line.waiting = false; };

    if (!this.synth || this.settings.muted || !this.voices.length) {
      silent();
      return;
    }

    const u = new SpeechSynthesisUtterance(part.text);
    const voice = this.voice;
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-IN';
    u.pitch = Math.min(2, Math.max(0.1, pitch));
    u.rate = Math.min(2, Math.max(0.4, rate));
    u.onstart = () => {
      if (this.line !== line) return;
      line.running = true; line.audible = true; line.waiting = false; line.time = 0;
    };
    u.onboundary = (e) => {
      if (this.line !== line || (e.name && e.name !== 'word')) return;
      // Snap the mouth to the word the voice has actually reached.
      const words = track.words;
      let w = null;
      for (const cand of words) { if (cand.start <= e.charIndex) w = cand; else break; }
      if (w && Math.abs(w.time - line.time) > 0.06) { line.time = w.time; }
    };
    u.onend = () => {
      if (this.line !== line) return;
      // Ended almost at once: the device produced no voice. Mouth the rest of the line instead of skipping it.
      if (!line.running || line.time < track.duration * 0.35) { clearTimeout(line.guard); silent(); } else finish();
    };
    u.onerror = () => {
      if (this.line !== line) return;
      // Speech was refused (often: no tap yet). Carry on silently so the line still plays.
      if (!line.running) silent(); else finish();
    };

    line.utterance = u;   // held so the browser does not drop it mid-sentence
    this.synth.speak(u);
    // Some browsers never report the end; do not let the queue hang.
    line.guard = setTimeout(() => { if (this.line === line) { this.synth.cancel(); finish(); } }, (track.duration * 2.2 + 6) * 1000);
    // If the voice has not started shortly, mouth the words without it.
    setTimeout(() => { if (this.line === line && line.waiting) silent(); }, 1500);
  }

  update(dt) {
    const m = this.mouth;
    let open = 0, width = 0.5;
    const line = this.line;

    if (line && line.running) {
      line.time += dt;
      const { track, part } = line;

      while (line.nextWord < track.words.length && track.words[line.nextWord].time <= line.time) {
        const w = track.words[line.nextWord++];
        while (line.nextTag < part.tags.length && part.tags[line.nextTag].index <= w.start) this.handlers.onTag?.(part.tags[line.nextTag++].name);
        if (!line.audible) this.handlers.onWord?.(w.word);
      }

      if (line.time <= track.duration + 0.05) {
        [open, width] = sampleTrack(track, line.time, line.cursor);
      } else if (line.audible) {
        // The voice is still going after our estimate ran out: keep the mouth moving.
        open = 0.25 + 0.4 * Math.abs(Math.sin(line.time * 9.5)) * (0.6 + 0.4 * Math.sin(line.time * 3.1));
        width = 0.5 + 0.25 * Math.sin(line.time * 5.3);
      } else {
        line.finish();
      }
    }

    m.open = lerp(m.open, open, damp(open > m.open ? 32 : 16, dt));
    m.width = lerp(m.width, width, damp(18, dt));
    m.active = this.speaking || m.open > 0.02;
  }
}

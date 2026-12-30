// Turns written text into timed mouth shapes, so the bot can lip sync to anything it says.
// Tuned for English spelling; other languages and scripts still give natural-looking talking
// because every letter maps to a mouth shape.

// [how open 0..1, how wide 0 (pursed) .. 1 (wide)]
export const SHAPES = {
  sil: [0, 0.5], PP: [0, 0.42], FF: [0.12, 0.55], TH: [0.2, 0.55], DD: [0.3, 0.6], KK: [0.36, 0.55], CH: [0.3, 0.3],
  SS: [0.16, 0.72], NN: [0.22, 0.55], RR: [0.3, 0.32], AA: [1, 0.6], E: [0.55, 0.82], IH: [0.4, 0.9], OH: [0.78, 0.28], OU: [0.42, 0.12],
};

const VOWELS = new Set(['AA', 'E', 'IH', 'OH', 'OU']);
const CONSONANTS = ['PP', 'FF', 'TH', 'DD', 'KK', 'CH', 'SS', 'NN', 'RR'];
const VOWEL_LIST = ['AA', 'E', 'IH', 'OH', 'OU'];
const VOWEL_TIME = 0.105, CONSONANT_TIME = 0.062, WORD_GAP = 0.035;

const isVowelChar = (c) => 'aeiouy'.includes(c);
const isLetter = (c) => /\p{L}|\p{M}/u.test(c);

function fold(word) {
  // Strip accents so é, ü, ñ and friends read as their base letters.
  return word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'\u2019]/g, '');
}

function wordToVisemes(raw) {
  const s = fold(raw);
  const n = s.length;
  const out = [];
  const add = (v, w = 1) => {
    const last = out[out.length - 1];
    if (last && last.v === v) last.w += w * 0.5;   // merge repeats so the mouth does not stutter
    else out.push({ v, w });
  };
  let vowels = 0;
  for (const ch of s) if (isVowelChar(ch)) vowels++;

  let i = 0;
  while (i < n) {
    const c = s[i], c1 = s[i + 1] || '', c2 = s[i + 2] || '';

    if (c < 'a' || c > 'z') {
      // Not a Latin letter: pick a shape from the character so speech still has rhythm.
      const code = c.codePointAt(0);
      if (code % 2 === 0) add(CONSONANTS[code % 9], 0.8);
      add(VOWEL_LIST[Math.floor(code / 2) % 5], 1);
      i++;
      continue;
    }

    if (c === 't' && c1 === 'c' && c2 === 'h') { add('CH', 1.1); i += 3; continue; }
    if (c === 'i' && c1 === 'g' && c2 === 'h') { add('AA', 0.8); add('IH', 0.6); i += 3; continue; }

    if (c1) {
      const pair = c + c1;
      let two = true;
      if (pair === 'sh' || pair === 'ch') add('CH', 1.1);
      else if (pair === 'th') add('TH', 1);
      else if (pair === 'ph') add('FF', 1);
      else if (pair === 'wh') add('OU', 0.6);
      else if (pair === 'ck') add('KK', 1);
      else if (pair === 'ng') add('NN', 1.1);
      else if (pair === 'qu') { add('KK', 0.8); add('OU', 0.5); }
      else if (pair === 'gh') { /* silent, as in "light" */ }
      else if (pair === 'kn' && i === 0) add('NN', 1);
      else if (pair === 'wr' && i === 0) add('RR', 1);
      else if (pair === 'oo') add('OU', 1.25);
      else if (pair === 'ou' || pair === 'ow') { add('AA', 0.7); add('OU', 0.6); }
      else if (pair === 'ee' || pair === 'ea') add('IH', 1.25);
      else if (pair === 'ai' || pair === 'ay' || pair === 'ei' || pair === 'ey') { add('E', 0.8); add('IH', 0.5); }
      else if (pair === 'oa') add('OH', 1.25);
      else if (pair === 'oi' || pair === 'oy') { add('OH', 0.8); add('IH', 0.5); }
      else if (pair === 'au' || pair === 'aw') add('OH', 1.2);
      else if (pair === 'ie') add('IH', 1.2);
      else if (pair === 'er' && i + 2 === n) add('RR', 1.1);
      else two = false;
      if (two) { i += 2; continue; }
      if (c === c1 && !isVowelChar(c)) { i++; continue; }   // doubled consonant sounds once
    }

    switch (c) {
      case 'a': add('AA'); break;
      case 'e':
        // Silent final e: "make", "time".
        if (!(i === n - 1 && n > 2 && vowels > 1 && !isVowelChar(s[i - 1]))) add('E');
        break;
      case 'i': add('IH'); break;
      case 'y': add('IH', i === 0 ? 0.6 : 1); break;
      case 'o': add('OH'); break;
      case 'u':
        // "but", "up" open the mouth; "blue", "use" purse it.
        if (c1 && !isVowelChar(c1) && (!c2 || !isVowelChar(c2))) add('AA', 0.8); else add('OU');
        break;
      case 'b': case 'p': case 'm': add('PP', 1.1); break;
      case 'f': case 'v': add('FF'); break;
      case 'd': case 't': add('DD', 0.9); break;
      case 'n': case 'l': add('NN'); break;
      case 'c': add(c1 === 'e' || c1 === 'i' || c1 === 'y' ? 'SS' : 'KK'); break;
      case 'k': case 'g': case 'q': add('KK'); break;
      case 'x': add('KK', 0.7); add('SS', 0.7); break;
      case 's': case 'z': add('SS'); break;
      case 'j': add('CH'); break;
      case 'r': add('RR'); break;
      case 'w': add('OU', 0.6); break;
      // h is only breath; the mouth takes the next vowel's shape
    }
    i++;
  }
  return out;
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function numberWords(v) {
  if (v >= 1e6) return numberWords(Math.floor(v / 1e6)) + ' million ' + (v % 1e6 ? numberWords(v % 1e6) : '');
  if (v >= 1000) return numberWords(Math.floor(v / 1000)) + ' thousand ' + (v % 1000 ? numberWords(v % 1000) : '');
  if (v >= 100) return ONES[Math.floor(v / 100)] + ' hundred ' + (v % 100 ? numberWords(v % 100) : '');
  if (v >= 20) return TENS[Math.floor(v / 10)] + (v % 10 ? ' ' + ONES[v % 10] : '');
  return ONES[v];
}

function digitsToWords(str) {
  const [whole, fraction] = str.replace(/,/g, '').split('.');
  let words = whole.length > 9 ? [...whole].map((d) => ONES[+d]).join(' ') : numberWords(parseInt(whole, 10) || 0);
  if (fraction) words += ' point ' + [...fraction].map((d) => ONES[+d]).join(' ');
  return words.trim();
}

// Builds the mouth shapes for a line of text. rate 1 is a normal speaking pace.
export function buildTrack(text, rate = 1) {
  const track = { keys: [], words: [], duration: 0 };
  let t = 0, i = 0;
  const n = text.length;

  const addWord = (word, start, end, mark = true) => {
    const vis = wordToVisemes(word);
    if (!vis.length) return;
    if (mark) track.words.push({ word, time: t, start, end });
    for (const { v, w } of vis) {
      const d = ((VOWELS.has(v) ? VOWEL_TIME : CONSONANT_TIME) * w) / rate;
      track.keys.push({ v, time: t, duration: d });
      t += d;
    }
    t += WORD_GAP / rate;
  };

  while (i < n) {
    const c = text[i];
    if (isLetter(c)) {
      const start = i;
      while (i < n && (isLetter(text[i]) || text[i] === "'" || text[i] === '\u2019')) i++;
      addWord(text.slice(start, i), start, i);
    } else if (c >= '0' && c <= '9') {
      const start = i;
      while (i < n && (/\d/.test(text[i]) || ((text[i] === '.' || text[i] === ',') && /\d/.test(text[i + 1] || '')))) i++;
      digitsToWords(text.slice(start, i)).split(' ').filter(Boolean).forEach((w, k) => addWord(w, start, i, k === 0));
    } else {
      if ('.!?\n'.includes(c)) t += 0.36 / rate;
      else if (',;:'.includes(c)) t += 0.2 / rate;
      else if ('-\u2013\u2014()'.includes(c)) t += 0.1 / rate;
      i++;
    }
  }
  track.duration = t;
  return track;
}

// Mouth shape at a moment in the track. Blends into the next shape so the mouth never snaps.
export function sampleTrack(track, time, state) {
  const keys = track.keys;
  const n = keys.length;
  if (!n) return SHAPES.sil;
  let c = Math.min(Math.max(state.cursor || 0, 0), n - 1);
  while (c > 0 && keys[c].time > time) c--;
  while (c < n - 1 && keys[c + 1].time <= time) c++;
  state.cursor = c;

  const k = keys[c];
  if (time < k.time || time > k.time + k.duration + 0.12) return SHAPES.sil;
  let [open, width] = SHAPES[k.v];
  const next = keys[c + 1];
  if (next && next.time - (k.time + k.duration) < 0.05) {
    const blend = Math.min(0.07, k.duration * 0.6);
    const into = (time - (next.time - blend)) / Math.max(1e-4, blend);
    if (into > 0) {
      const x = Math.min(1, into);
      const s = x * x * (3 - 2 * x) * 0.5;
      open += (SHAPES[next.v][0] - open) * s;
      width += (SHAPES[next.v][1] - width) * s;
    }
  }
  return [open, width];
}

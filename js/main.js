// Wires the page together: the 3D bot, touch reactions, the voice and the chat.
import { Bot, GESTURES } from './bot.js';
import { EXPRESSIONS } from './face.js';
import { Speech, stripTags } from './speech.js';
import { Brain, BOT_NAME } from './brain.js';
import { attachInteractions } from './interact.js';
import * as sfx from './sfx.js';
import { icon, TINT } from './icons.js';

const $ = (id) => document.getElementById(id);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const rand = (a, b) => a + Math.random() * (b - a);

const el = {
  stage: $('stage'), canvas: $('view'), emotes: $('emotes'), hint: $('hint'), caption: $('caption'), status: $('status'),
  reactions: $('reactions'), messages: $('messages'), chips: $('chips'), form: $('chatForm'), input: $('chatInput'),
  mic: $('micBtn'), sound: $('soundBtn'), settingsBtn: $('settingsBtn'), settings: $('settings'), start: $('start'), startBtn: $('startBtn'),
  voiceSelect: $('voiceSelect'), voiceNote: $('voiceNote'), pitch: $('pitch'), pitchOut: $('pitchOut'), rate: $('rate'), rateOut: $('rateOut'),
  testVoice: $('testVoice'), swatches: $('swatches'), eyeCustom: $('eyeCustom'), flameSwatches: $('flameSwatches'), flameCustom: $('flameCustom'), bars: $('barsMouth'),
  characters: $('characters'), backgrounds: $('backgrounds'),
};

const speech = new Speech();
const brain = new Brain();
let bot;

try {
  bot = new Bot(el.canvas);
} catch (err) {
  fatal('This demo needs WebGL, which this browser or device has switched off.');
  throw err;
}

const state = { started: false, lastActive: performance.now(), lastQuip: 0, asleep: false, nextIdle: 6, petting: false, petEmote: 0, captionTimer: 0 };

function fatal(message) {
  const p = document.createElement('p');
  p.className = 'fatal';
  p.textContent = message;
  document.body.append(p);
}

// ------------------------------------------------------------------ Layout

// Phones shrink the visible area when the keyboard opens; follow it so the input stays in view.
function fitViewport() {
  const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-h', h + 'px');
  window.scrollTo(0, 0);
}
fitViewport();
window.visualViewport?.addEventListener('resize', fitViewport);
window.addEventListener('resize', fitViewport);

new ResizeObserver(() => bot.resize(el.stage.clientWidth, el.stage.clientHeight)).observe(el.stage);
bot.resize(el.stage.clientWidth, el.stage.clientHeight);

// ----------------------------------------------------------------- Actions

function setStatus(text, stateName = '') {
  el.status.textContent = text;
  el.status.dataset.state = stateName;
}

// A little icon that floats up off the character.
function emote(name, count = 1) {
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const p = bot.screenPosition();
      const s = document.createElement('span');
      s.className = 'emote';
      s.innerHTML = icon(name);
      if (TINT[name]) s.style.color = TINT[name];
      s.style.left = p.x + rand(-26, 26) + 'px';
      s.style.top = p.y + rand(-8, 8) + 'px';
      s.style.setProperty('--dx', rand(-40, 40) + 'px');
      s.addEventListener('animationend', () => s.remove());
      el.emotes.append(s);
    }, i * 170);
  }
}

// Carries out one tag: a gesture, an expression or a special move.
function act(name, hold = 3.5) {
  if (GESTURES[name]) {
    bot.play(name);
    const paired = { wave: 'happy', celebrate: 'excited', spin: 'excited', dance: 'excited', think: 'thinking' }[name];
    if (paired) bot.setExpression(paired, GESTURES[name]);
    if (name === 'celebrate') { sfx.play('cheer'); emote('party', 3); }
    else if (name === 'spin') sfx.play('whoosh');
    else if (name === 'dance') emote('music', 3);
    return;
  }
  if (name === 'landing' || name === 'flyby') {
    if (bot.power(name)) bot.setExpression(name === 'landing' ? 'angry' : 'excited', name === 'landing' ? 2.2 : 4);
    return;
  }
  if (name === 'boost') { bot.boost(); sfx.play('thrust'); return; }
  if (name === 'hop') { bot.hop(); return; }
  if (EXPRESSIONS[name]) {
    bot.setExpression(name, hold);
    if (name === 'love') emote('heart', 3);
    else if (name === 'angry') emote('anger');
    else if (name === 'sleepy') emote('zzz');
    else if (name === 'surprised') emote('alert');
  }
}

function showCaption(text) {
  clearTimeout(state.captionTimer);
  el.caption.textContent = text;
  el.caption.classList.add('show');
}

function hideCaption(delay = 900) {
  clearTimeout(state.captionTimer);
  state.captionTimer = setTimeout(() => el.caption.classList.remove('show'), delay);
}

// Makes the bot say a line aloud. Tags in the text fire as the sentence reaches them.
function say(text, { toChat = true } = {}) {
  const clean = stripTags(text).text.replace(/\s+/g, ' ');
  if (toChat) addMessage('bot', clean);
  showCaption(clean);
  setStatus('Talking', 'talking');
  const voiceless = !speech.supported || !speech.voices.length;
  speech.speak(text, {
    onTag: (tag) => act(tag),
    onWord: () => { if (voiceless) sfx.play('blip'); },
    onEnd: () => { hideCaption(); setStatus(state.asleep ? 'Asleep' : 'Online', state.asleep ? 'asleep' : ''); },
  });
}

// A short remark in reaction to a touch. Never talks over a chat answer, and not too often.
function quip(lines) {
  const now = performance.now();
  if (speech.speaking || now - state.lastQuip < 3200) return;
  state.lastQuip = now;
  say(pick(lines), { toChat: false });
}

function wake() {
  state.lastActive = performance.now();
  if (!state.asleep) return false;
  state.asleep = false;
  bot.setAsleep(false);
  bot.face.defaultExpression = 'neutral';
  bot.setExpression('surprised', 1.2);
  bot.hop(0.7);
  sfx.play('wow');
  setStatus('Online');
  quip(['Oh! I dozed off. I am awake, I am awake!', 'Huh? Oh, hello! I was just resting my eyes.']);
  return true;
}

// ----------------------------------------------------------------- Touches

function onTouchEvent(type, detail = {}) {
  if (!state.started) return;
  el.hint.classList.add('gone');
  const justWoke = wake();
  if (justWoke) return;

  switch (type) {
    case 'tap':
      if (detail.part === 'head') {
        bot.setExpression('happy', 1.6); bot.hop(0.55); sfx.play('giggle'); emote('sparkle');
        quip(['Hehe!', 'That tickles!', 'Boop!', 'Hee hee, again!']);
      } else if (detail.part === 'face') {
        bot.setExpression('surprised', 1.1); bot.face.blink(2); sfx.play('boop'); emote('alert');
        quip(['Eep! My screen!', 'Hey, no fingerprints!', 'Oho! Right on my nose.']);
      } else if (detail.part === 'armL' || detail.part === 'armR') {
        bot.play('wave', detail.part === 'armL'); bot.setExpression('happy', 2.2); sfx.play('boop'); emote('hand');
        quip(['High five!', 'Hello hello!', 'Up top!']);
      } else if (bot.isWorker) {
        bot.boost(); bot.setExpression('surprised', 1.2); sfx.play('thrust'); emote('flame');
        quip(['Jet boots, go!', 'Whoa! Lift off!', 'Hey, that tickles!']);
      } else {
        bot.boost(); bot.setExpression('surprised', 1.2); sfx.play('thrust'); emote('flame');
        quip(['Careful, that part is hot!', 'Whoa! Thrusters!', 'Arre, that is my engine!']);
      }
      break;

    case 'doubletap':
      act('spin'); emote('spin', 2);
      quip(['Wheee!', 'Round and round!', 'Again, again!']);
      break;

    case 'poked':
      bot.setExpression('angry', 2.6); bot.play('shake'); sfx.play('angry'); emote('anger', 2);
      quip(['Arre! Stop poking me, na!', 'Hey hey hey! One at a time!', 'Okay, okay, I felt that!']);
      break;

    case 'longpress':
      bot.setExpression('wink', 1.8); sfx.play('boop'); emote('wink');
      quip(['Our little secret.', 'I see you!']);
      break;

    case 'petstart':
      state.petting = true;
      bot.face.defaultExpression = 'love';
      bot.setExpression('love');
      sfx.play('purr'); emote('heart');
      break;

    case 'pet':
      sfx.play('purr'); emote('heart');
      break;

    case 'petend':
      state.petting = false;
      bot.face.defaultExpression = 'neutral';
      bot.setExpression('happy', 2);
      quip(['Aww, thank you!', 'That felt so nice.', 'More head pats, please!']);
      break;

    case 'dragstart':
      bot.setExpression('surprised', 1.5); sfx.play('wow');
      quip(['Whoa!', 'Where are we going?', 'Flying time!']);
      break;

    case 'dragend':
      if (detail.speed > 1.6) {
        act('spin'); emote('spin', 3);
        quip(['Wheee! Again, again!', 'That was a fast one!']);
      } else {
        bot.setExpression('happy', 1.6); sfx.play('boop');
        quip(['Thanks for the ride!', 'Back home I go.']);
      }
      break;
  }
}

attachInteractions(bot, el.canvas, onTouchEvent);

// Sound and a jolt to go with the powers.
bot.onPower = (kind) => {
  if (kind === 'whoosh') { sfx.play('whoosh'); return; }
  sfx.play('slam');
  emote('burst', 2);
  el.stage.classList.remove('shake');
  void el.stage.offsetWidth;
  el.stage.classList.add('shake');
  bot.setExpression('happy', 2.5);
};
// Keep the backdrop's horizon where the 3D floor is.
bot.onResize = () => el.stage.style.setProperty('--h', (bot.horizon * 100).toFixed(1) + '%');
bot.onResize();

for (const b of el.reactions.querySelectorAll('button[data-act]')) b.innerHTML = icon(b.dataset.act);

el.reactions.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-act]');
  if (!button || !state.started) return;
  wake();
  sfx.play('pop');
  act(button.dataset.act, 3);
  if (button.dataset.act === 'sad') sfx.play('sad');
  if (button.dataset.act === 'angry') sfx.play('angry');
  if (button.dataset.act === 'sleepy') sfx.play('yawn');
});

// Rows that scroll sideways (reactions, suggestions): mouse wheel and click-and-drag work as well as a swipe.
function sideScroll(box) {
  const hint = () => {
    box.classList.toggle('more-left', box.scrollLeft > 4);
    box.classList.toggle('more-right', box.scrollLeft + box.clientWidth < box.scrollWidth - 4);
  };
  box.addEventListener('scroll', hint, { passive: true });
  new ResizeObserver(hint).observe(box);
  new MutationObserver(hint).observe(box, { childList: true });

  box.addEventListener('wheel', (e) => {
    if (box.scrollWidth <= box.clientWidth) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    box.scrollLeft += delta;
    e.preventDefault();
  }, { passive: false });

  let drag = null;
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: box.scrollLeft, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) { drag.moved = true; box.classList.add('dragging'); }
    if (drag.moved) box.scrollLeft = drag.left - dx;
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    drag = null;
    // Keep buttons inert until the click that ends the drag has passed.
    setTimeout(() => box.classList.remove('dragging'), 0);
  });
}
sideScroll(el.reactions);
sideScroll(el.chips);

// -------------------------------------------------------------------- Chat

function addMessage(who, text) {
  const div = document.createElement('div');
  div.className = 'msg ' + who;
  div.textContent = text;
  el.messages.append(div);
  el.messages.scrollTop = el.messages.scrollHeight;
  return div;
}

function renderChips() {
  el.chips.replaceChildren(...brain.chips().map((label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim();
    b.addEventListener('click', () => send(label));
    return b;
  }));
}

async function send(raw) {
  // Emoji on the suggestion chips are decoration, not part of the message.
  const text = raw.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
  if (!text || !state.started) return;
  wake();
  speech.stop();
  sfx.play('pop');
  addMessage('user', text);

  const typing = document.createElement('div');
  typing.className = 'msg bot typing';
  typing.innerHTML = '<i></i><i></i><i></i>';
  el.messages.append(typing);
  el.messages.scrollTop = el.messages.scrollHeight;
  bot.setExpression('thinking', 1.2);
  bot.glanceAt(18, 12, 0.9);

  const [reply] = await Promise.all([brain.reply(text), new Promise((r) => setTimeout(r, rand(420, 760)))]);
  typing.remove();
  say(reply);
  renderChips();
}

el.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = el.input.value;
  el.input.value = '';
  send(text);
});

// Speak instead of typing, where the browser can listen.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Recognition) {
  el.mic.hidden = false;
  let recognition = null;
  el.mic.addEventListener('click', () => {
    if (recognition) { recognition.stop(); return; }
    speech.stop();
    recognition = new Recognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    let heard = '';
    recognition.onstart = () => {
      el.mic.classList.add('listening');
      setStatus('Listening', 'listening');
      bot.setExpression('thinking', 8);
      el.input.value = '';
      el.input.placeholder = 'Listening…';
    };
    // Show the words in the text field as they are recognised. Nothing is sent until you stop talking.
    recognition.onresult = (e) => {
      heard = Array.from(e.results).map((r) => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
      el.input.value = heard;
    };
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      el.mic.classList.remove('listening');
      el.input.placeholder = 'Say something to Mitra…';
      if (el.status.dataset.state === 'listening') setStatus('Online');
      bot.setExpression('neutral');
      recognition = null;
      if (heard) {
        el.input.value = '';
        send(heard);
      }
    };
    recognition.onerror = done;
    recognition.onend = done;
    try { recognition.start(); } catch { done(); }
  });
}

// ---------------------------------------------------------------- Settings

function applyMuted(muted) {
  speech.set('muted', muted);
  sfx.setMuted(muted);
  el.sound.setAttribute('aria-pressed', String(!muted));
  el.sound.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
}
applyMuted(!!speech.settings.muted);
el.sound.addEventListener('click', () => applyMuted(!speech.settings.muted));

function fillVoices() {
  const current = speech.voice;
  el.voiceSelect.replaceChildren(...speech.voices.map((v) => {
    const o = document.createElement('option');
    o.value = v.voiceURI;
    o.textContent = `${v.name.replace(/^Microsoft |^Google /, '')} (${v.lang})`;
    o.selected = current && v.voiceURI === current.voiceURI;
    return o;
  }));
  if (!speech.supported || !speech.voices.length) {
    el.voiceNote.textContent = 'This browser has no built-in voice, so Mitra talks in beeps here. Try Chrome, Edge or Safari.';
  } else if (!speech.hasIndianVoice) {
    el.voiceNote.textContent = 'This device has no Indian English voice installed. For the most natural one, open this page in Microsoft Edge or on an Android phone.';
  } else {
    el.voiceNote.textContent = '';
  }
}
speech.onVoicesChanged = fillVoices;
fillVoices();

el.voiceSelect.addEventListener('change', () => speech.set('voiceURI', el.voiceSelect.value));
const syncSliders = () => {
  el.pitch.value = speech.settings.pitch; el.pitchOut.textContent = (+speech.settings.pitch).toFixed(2);
  el.rate.value = speech.settings.rate; el.rateOut.textContent = (+speech.settings.rate).toFixed(2);
};
syncSliders();
el.pitch.addEventListener('input', () => { speech.set('pitch', +el.pitch.value); syncSliders(); });
el.rate.addEventListener('input', () => { speech.set('rate', +el.rate.value); syncSliders(); });
el.testVoice.addEventListener('click', () => say('Namaste! [wave] This is how I sound. Nice, na?', { toChat: false }));
el.settingsBtn.addEventListener('click', () => { fillVoices(); el.settings.showModal(); });
el.settings.addEventListener('click', (e) => { if (e.target === el.settings) el.settings.close(); });

// Look: character, background, colours and mouth style, remembered between visits.
const look = { eye: '#ff8a1f', flame: '#ff6a0d', bars: false, character: 'bot', bg: 'studio' };
try { Object.assign(look, JSON.parse(localStorage.getItem('mascot.look') || '{}')); } catch { /* first visit */ }

function applyLook(save = true) {
  bot.face.setColor(look.eye);
  bot.setFlameColor(look.flame);
  bot.face.mouthStyle = look.bars ? 1 : 0;
  document.documentElement.style.setProperty('--accent', look.eye);
  el.bars.checked = look.bars;
  el.eyeCustom.value = look.eye;
  el.flameCustom.value = look.flame;
  const mark = (box, value) => box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.color === value)));
  mark(el.swatches, look.eye);
  mark(el.flameSwatches, look.flame);
  const choose = (box, value) => box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.value === value)));
  choose(el.characters, look.character);
  choose(el.backgrounds, look.bg);
  el.stage.dataset.bg = look.bg;
  el.stage.dataset.char = bot.isWorker ? 'worker' : 'bot';
  if (save) { try { localStorage.setItem('mascot.look', JSON.stringify(look)); } catch { /* private mode */ } }
}

function colourPicker(box, custom, key) {
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-color]');
    if (b) { look[key] = b.dataset.color; applyLook(); }
  });
  custom.addEventListener('input', () => { look[key] = custom.value; applyLook(); });
}
colourPicker(el.swatches, el.eyeCustom, 'eye');
colourPicker(el.flameSwatches, el.flameCustom, 'flame');
el.bars.addEventListener('change', () => { look.bars = el.bars.checked; applyLook(); });

el.backgrounds.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-value]');
  if (b) { look.bg = b.dataset.value; applyLook(); }
});

// Swap the character. The worker's model is fetched the first time it is picked.
async function setCharacter(name, entrance = true) {
  el.characters.classList.add('busy');
  try {
    await bot.setCharacter(name);
    look.character = name;
  } catch (err) {
    console.error(err);
    look.character = 'bot';
    await bot.setCharacter('bot');
    showBanner('That character could not be loaded. Check your connection and try again.', '', null, null);
  }
  el.characters.classList.remove('busy');
  applyLook();
  if (entrance && state.started) { wake(); bot.dropIn(); }
}
el.characters.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-value]');
  if (b && b.dataset.value !== look.character && !el.characters.classList.contains('busy')) setCharacter(b.dataset.value);
});

// ------------------------------------------------------------------- Start

el.startBtn.addEventListener('click', () => {
  // Sound and speech are only allowed after a tap, so both are unlocked here.
  sfx.unlock();
  speech.unlock();
  state.started = true;
  state.lastActive = performance.now();
  el.start.classList.add('gone');
  bot.hop(0.8);
  setTimeout(() => say(brain.greeting()), 350);
  renderChips();
  setTimeout(offerInstall, 6000);
});

// ------------------------------------------------------- App install, offline

const banner = { box: $('banner'), text: $('bannerText'), action: $('bannerAction'), close: $('bannerClose'), onAction: null, onClose: null };

function showBanner(text, actionLabel, onAction, onClose) {
  banner.text.textContent = text;
  banner.action.hidden = !actionLabel;
  banner.action.textContent = actionLabel || '';
  banner.onAction = onAction;
  banner.onClose = onClose;
  banner.box.hidden = false;
}
banner.action.addEventListener('click', () => { banner.box.hidden = true; banner.onAction?.(); });
banner.close.addEventListener('click', () => { banner.box.hidden = true; banner.onClose?.(); });

const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const stored = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };
let installPrompt = null;

function offerInstall() {
  if (installed || !state.started || !banner.box.hidden || stored('mascot.installDismissed')) return;
  const dismiss = () => store('mascot.installDismissed', '1');
  if (installPrompt) {
    showBanner('Install Mitra as an app. It opens full screen and works offline.', 'Install', async () => {
      const prompt = installPrompt;
      installPrompt = null;
      prompt.prompt();
      const choice = await prompt.userChoice.catch(() => null);
      if (!choice || choice.outcome !== 'accepted') dismiss();
    }, dismiss);
  } else if (/iphone|ipad|ipod/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent)) {
    showBanner('Install Mitra: tap the Share button, then "Add to Home Screen".', '', null, dismiss);
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  offerInstall();
});
window.addEventListener('appinstalled', () => { installPrompt = null; banner.box.hidden = true; });

if ('serviceWorker' in navigator) {
  // Opened without a connection: this is the saved copy, so offer the latest once the connection is back.
  const loadedOffline = !navigator.onLine;
  navigator.serviceWorker.register('sw.js').then((registration) => {
    window.addEventListener('online', () => {
      registration.update().catch(() => {});
      if (loadedOffline) showBanner('You are back online. Reload to get the latest version.', 'Reload', () => location.reload());
    });
  }).catch(() => { /* offline support is optional */ });
  window.addEventListener('offline', () => {
    const note = 'You are offline. Mitra keeps working from the saved copy.';
    showBanner(note, '', null, null);
    setTimeout(() => { if (banner.text.textContent === note) banner.box.hidden = true; }, 5000);
  });
}

// -------------------------------------------------------------------- Loop

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  speech.update(dt);
  bot.mouth = speech.mouth;
  bot.update(dt);
  bot.render();

  if (state.started && bot.ready) {
    const busy = speech.speaking || bot.isGesturing || bot.dragging || state.petting;
    if (busy) state.lastActive = now;

    // Nod off after a while with nobody around.
    if (!state.asleep && now - state.lastActive > 75000) {
      state.asleep = true;
      bot.setAsleep(true);
      bot.face.defaultExpression = 'asleep';
      bot.setExpression('asleep');
      sfx.play('yawn');
      setStatus('Asleep', 'asleep');
    }
    if (state.asleep) {
      state.petEmote -= dt;
      if (state.petEmote <= 0) { emote('zzz'); state.petEmote = 3.2; }
    }

    // Small signs of life while waiting.
    state.nextIdle -= dt;
    if (state.nextIdle <= 0) {
      state.nextIdle = rand(5, 10);
      if (!busy && !state.asleep && !bot.pointer.active) {
        const roll = Math.random();
        if (roll < 0.55) bot.glanceAt(rand(-40, 40), rand(-10, 18), rand(0.8, 1.7));
        else if (roll < 0.8) bot.face.blink(2);
        else if (bot.face.expression === 'neutral') bot.setExpression('happy', 1.5);
      }
    }
  }
  requestAnimationFrame(frame);
}

bot.load().then(async () => {
  if (look.character === 'worker') await setCharacter('worker', false);
  applyLook(false);
  setStatus('Online');
  el.startBtn.disabled = false;
  el.startBtn.textContent = `Say hello to ${BOT_NAME}`;
  requestAnimationFrame(frame);
}).catch((err) => {
  console.error(err);
  fatal('Mitra could not be loaded. Please check your connection and reload the page.');
});

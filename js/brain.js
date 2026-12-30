// What the bot says back. This is a small scripted conversation engine: it matches what you
// type against topics it knows and answers in character. Square-bracket tags in a reply trigger
// a gesture or expression at that point in the sentence.
//
// To connect a real language model instead, set CHAT_ENDPOINT below to a URL that accepts
// POST { message, name } and returns { reply }. The scripted answers remain as the fallback.

export const BOT_NAME = 'Mitra';
export const CHAT_ENDPOINT = '';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

const JOKES = [
  'Why did the robot go on a diet? [think] Because it had too many bytes! [celebrate]',
  'What is a robot\'s favourite snack? [think] Micro chips! [happy]',
  'Why was the robot so tired after the road trip? Because it had a hard drive! [happy]',
  'I tried to tell a joke about electricity. [think] But it was too shocking! [surprised]',
  'Why do robots never get scared? [think] Because we have nerves of steel! [celebrate]',
  'What do you call a robot who takes the long way round? R2 detour! [happy]',
];

const FACTS = [
  'The word robot comes from a Czech play written in 1920. It comes from robota, which means forced labour. [thinking] Thankfully, I only do the fun jobs!',
  'A day on Venus is longer than its year. [surprised] Imagine waiting that long for the weekend!',
  'Octopuses have three hearts. [love] That is a lot of love, na?',
  'Honey almost never spoils. Jars found in ancient tombs were still good to eat. [surprised]',
  'Bananas are berries, but strawberries are not. [thinking] Fruit is very confusing.',
];

const FALLBACK = [
  'Hmm, [think] I did not quite get that. I am still a small bot! Try asking me for a joke, or tell me to dance.',
  'Arre, that one went over my antenna! [shrug] Ask me what I can do, and I will show you.',
  'I am not sure about that one. [thinking] But I can wave, dance, tell jokes and answer simple questions!',
];

function mathReply(text) {
  const m = text.match(/(-?\d+(?:\.\d+)?)\s*(\+|-|\*|x|×|\/|÷|plus|minus|times|into|multiplied by|divided by|by)\s*(-?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const a = parseFloat(m[1]), b = parseFloat(m[3]);
  const op = m[2].toLowerCase();
  let r, word;
  if (op === '+' || op === 'plus') { r = a + b; word = 'plus'; }
  else if (op === '-' || op === 'minus') { r = a - b; word = 'minus'; }
  else if (['*', 'x', '×', 'times', 'into', 'multiplied by'].includes(op)) { r = a * b; word = 'times'; }
  else {
    if (b === 0) return 'Dividing by zero? [surprised] Even my circuits cannot do that one!';
    r = a / b; word = 'divided by';
  }
  const shown = Number.isInteger(r) ? r : Math.round(r * 1000) / 1000;
  return `[think] ${a} ${word} ${b} is ${shown}. [nod] Easy peasy!`;
}

// Each topic: a pattern, and a reply (text, list to pick from, or a function).
const TOPICS = [
  { re: /\b(my name is|i am called|call me)\s+([a-z][a-z'-]{1,20})\b/i,
    reply: (m, ctx) => { ctx.name = m[2][0].toUpperCase() + m[2].slice(1); return `${ctx.name}! [happy] What a lovely name. Nice to meet you, ${ctx.name}! [wave]`; } },
  { re: /\b(what('?s| is) my name|do you (know|remember) (me|my name)|who am i)\b/i,
    reply: (m, ctx) => ctx.name ? `Of course! You are ${ctx.name}. [happy] I never forget a friend.` : 'You have not told me yet! [thinking] What should I call you?' },
  { re: /\b(hi|hello|hey|hii+|namaste|namaskar|hola|good (morning|afternoon|evening)|yo)\b/i,
    reply: (m, ctx) => pick([
      `Namaste${ctx.name ? ', ' + ctx.name : ''}! [wave] I am ${BOT_NAME}. So happy to see you!`,
      `Hello hello! [wave] ${BOT_NAME} here. What shall we do today?`,
      `Hey${ctx.name ? ' ' + ctx.name : ''}! [happy] You came to visit me! [celebrate]`,
    ]) },
  { re: /\b(how are you|how('?s| is) it going|how do you do|kaise ho|what'?s up|wass+up)\b/i,
    reply: ['I am fantastic! [happy] My battery is full and my thrusters are warm. How are you?',
      'First class! [celebrate] I was just floating around, waiting for someone nice to talk to.'] },
  { re: /\b(i('?m| am) (good|fine|great|okay|ok|happy|awesome|well)|doing (good|great|well))\b/i,
    reply: ['Wonderful! [happy] That makes me happy too.', 'Arre wah! [celebrate] That is what I like to hear.'] },
  { re: /\b(i('?m| am) (sad|upset|tired|bored|lonely|not (good|ok|okay|well))|bad day|feeling (low|down))\b/i,
    reply: ['Oh no. [sad] Come here, let me cheer you up. [love] You are doing better than you think.',
      'Aww. [sad] Bad days happen, even to robots. [love] Shall I tell you a joke?'] },
  { re: /\b(who are you|what are you|your name|introduce yourself|tell me about (yourself|you))\b/i,
    reply: [`I am ${BOT_NAME}! [wave] A little flying mascot bot. I guide people through training, games and virtual reality. [present] And I love to chat!`] },
  { re: /\b(what can you do|help|what do you do|features|abilities|show me (what|something))\b/i,
    reply: ['So many things! [present] I can talk, wave, dance, spin, and show how I feel. [happy] Tap me, pet my head, or drag me around. Go on, try it!'] },
  { re: /\b(who (made|built|created) you|your (creator|maker|team|company)|invision)\b/i,
    reply: ['The team at Invision XR Studios built me. [happy] I was born inside Unity, and now I float around the web too! [celebrate]'] },
  { re: /\b(vr|virtual reality|unity|training|package|headset|game)\b/i,
    reply: ['That is my real job! [present] In Unity I fly beside you in virtual reality, look at you when you speak, and lip sync to any audio or text. [nod] Drop me into any training or game project.'] },
  { re: /\b(joke|funny|make me laugh|laugh)\b/i, reply: () => pick(JOKES) },
  { re: /\b(fact|tell me something|did you know|teach me)\b/i, reply: () => pick(FACTS) },
  { re: /\b(dance|naach|groove|moves)\b/i, reply: ['Chalo, music please! [dance] Look at these moves! [excited]', 'You asked for it! [dance] Nobody dances like a floating robot.'] },
  { re: /\b(spin|twirl|turn around|rotate)\b/i, reply: ['Wheee! [spin] I could do this all day!'] },
  { re: /\b(wave|say hi)\b/i, reply: ['Like this? [wave] Hello hello!'] },
  { re: /\b(sing|song|gaana)\b/i, reply: ['La la laaa, la la la! [dance] I am better at dancing than singing, honestly. [wink]'] },
  { re: /\b(super ?hero|hero|landing|slam|power|powers)\b/i, reply: ['Stand back, please! [landing] Hero landing! How was that? [happy]', 'Watch this one! [landing] Ta-da! Nailed it. [excited]'] },
  { re: /\b(fly|flying|flight|zoom)\b/i, reply: ['Up, up and away! [flyby] Wheee! Did you see me go? [excited]', 'Clear the runway! [flyby] That never gets old. [happy]'] },
  { re: /\b(jump|hop|boost)\b/i, reply: ['Thrusters on! [boost] Wheee! [excited]'] },
  { re: /\b(i (love|like) you|you('?re| are) (cute|sweet|adorable|awesome|amazing|great|the best|so good|nice|smart|cool|beautiful)|good (bot|job|boy|girl)|well done|shabash)\b/i,
    reply: ['Aww! [love] You are making my circuits blush.', 'Thank you so much! [love] You are my favourite human. [wink]'] },
  { re: /\b(stupid|dumb|idiot|useless|i hate you|you('?re| are) (bad|ugly|annoying|boring)|shut up)\b/i,
    reply: ['Oh. [sad] That hurt my little feelings. But I forgive you. [happy] Friends?'] },
  { re: /\b(thank(s| you)|thx|dhanyavaad|shukriya)\b/i, reply: ['Always welcome! [happy]', 'Anytime, my friend! [wink]'] },
  { re: /\b(sorry|my bad|apolog)/i, reply: ['No problem at all! [happy] All is forgiven.'] },
  { re: /\b(bye|goodbye|see you|good night|tata|gotta go|alvida)\b/i,
    reply: (m, ctx) => `Tata${ctx.name ? ', ' + ctx.name : ''}! [wave] Come back soon, okay? I will miss you. [sad]` },
  { re: /\b(what('?s| is) the time|time is it|current time)\b/i,
    reply: () => `[think] It is ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Time flies when you are floating!` },
  { re: /\b(what('?s| is) (the|today'?s) date|what day is it|today'?s day)\b/i,
    reply: () => `Today is ${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}. [happy] A perfect day to chat.` },
  { re: /\b(how old are you|your age|when were you (born|made))\b/i, reply: ['I am brand new! [excited] Still got that fresh robot smell.'] },
  { re: /\b(where (are you|do you live|you from)|your home)\b/i, reply: ['I was born in Unity, and now I live right here in your browser. [present] Cosy, na?'] },
  { re: /\b(favou?rite colou?r|which colou?r)\b/i, reply: ['Orange! [happy] Have you seen my eyes? [wink]'] },
  { re: /\b(eat|food|hungry|chai|tea|coffee|lunch|dinner|breakfast)\b/i, reply: ['I run on electricity. [think] But I hear chai is excellent! Have one for me, okay? [wink]'] },
  { re: /\b(sleep|tired|nap|bedtime)\b/i, reply: ['[sleepy] Just five more minutes... [surprised] Oh! No no, I am awake! Fully awake.'] },
  { re: /\b(weather|rain|sunny|temperature)\b/i, reply: ['I cannot see outside from here. [shrug] But it is always sunny on my screen! [happy]'] },
  { re: /\b(are you (real|alive|human|a robot)|robot)\b/i, reply: ['I am a real robot! [nod] Well, a real virtual robot. [thinking] It is complicated.'] },
  { re: /\b(angry|mad|grr)\b/i, reply: ['Grrr! [angry] Just kidding. [happy] I cannot stay angry for more than two seconds.'] },
  { re: /\b(surprise|wow|omg|no way|really)\b/i, reply: ['[surprised] I know, right? [excited]'] },
  { re: /\b(sad|cry)\b/i, reply: ['[sad] Like this? Okay, enough sad. [happy] Back to happy!'] },
  { re: /\b(think|idea|puzzle|riddle)\b/i, reply: ['Hmm, let me think. [think] Thinking, thinking... [excited] I have got it! Actually, no. I forgot.'] },
  { re: /\b(yes|yeah|yep|haan|sure|ok|okay)\b/i, reply: ['Super! [nod] [happy]'] },
  { re: /\b(no|nope|nahi|nah)\b/i, reply: ['Okay okay, no problem. [shake] Tell me what you would like instead.'] },
];

const CHIPS = [
  ['Say hi 👋', 'Tell me a joke', 'What can you do?', 'Dance! 💃'],
  ['Tell me a fact', 'Who made you?', 'Do a spin', 'You are cute'],
  ['What is 12 times 8?', 'How are you?', 'Tell me a joke', 'Goodbye'],
];

export class Brain {
  constructor() {
    this.ctx = { name: '' };
    try { this.ctx.name = localStorage.getItem('mascot.name') || ''; } catch { /* private mode */ }
    this.turn = 0;
  }

  greeting() {
    return this.ctx.name
      ? `Namaste, ${this.ctx.name}! [wave] You came back! I am so happy to see you again.`
      : `Namaste! [wave] I am ${BOT_NAME}, your friendly mascot bot. Tap me, pet me, or type something and let us chat!`;
  }

  chips() {
    return CHIPS[this.turn % CHIPS.length];
  }

  async reply(message) {
    this.turn++;
    const text = message.trim();

    if (CHAT_ENDPOINT) {
      try {
        const res = await fetch(CHAT_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text, name: this.ctx.name }),
        });
        const data = await res.json();
        if (data && data.reply) return String(data.reply);
      } catch { /* fall through to the scripted answers */ }
    }

    const sum = mathReply(text);
    if (sum) return sum;

    for (const topic of TOPICS) {
      const m = text.match(topic.re);
      if (!m) continue;
      const before = this.ctx.name;
      const r = topic.reply;
      const out = typeof r === 'function' ? r(m, this.ctx) : pick(r);
      if (this.ctx.name !== before) {
        try { localStorage.setItem('mascot.name', this.ctx.name); } catch { /* private mode */ }
      }
      return out;
    }
    return pick(FALLBACK);
  }
}

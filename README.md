# Mitra · Mascot Bot (web demo)

An interactive 3D mascot you can tap, pet, drag and chat with. It talks back with lip sync, gestures and
expressions, flies across the screen, and runs entirely in the browser.

**Live demo:** https://r2dapps.github.io/mascotbot/

- No build step, no server, no accounts and no API keys. It is a folder of static files.
- Free to host anywhere that serves files, such as GitHub Pages.
- Works on desktop, tablet and phone, and can be installed as an app.

## Contents

- [What it does](#what-it-does)
- [Characters](#characters)
- [Powers](#powers)
- [Touch and mouse](#touch-and-mouse)
- [Reactions bar](#reactions-bar)
- [Chat](#chat)
- [Voice](#voice)
- [Settings](#settings)
- [Backgrounds](#backgrounds)
- [Install as an app, and offline use](#install-as-an-app-and-offline-use)
- [Run it locally](#run-it-locally)
- [Host it](#host-it)
- [Project layout](#project-layout)
- [Make it yours](#make-it-yours)
- [Costs and privacy](#costs-and-privacy)
- [Browser support](#browser-support)
- [Other branches](#other-branches)

## What it does

- **Two 3D characters**: Mitra the flying robot and a safety hero in a hard hat. Switch between them in settings.
- **Lip sync**: the mouth follows whatever is being said, word by word.
- **Expressions**: happy, excited, sad, angry, surprised, sleepy, thinking, wink and love, plus blinking and falling asleep
  when left alone.
- **Gestures**: wave, nod, shake, celebrate, think, present, point, spin, shrug and dance.
- **Powers**: a hero landing and a fly-across, with flames, a shock ring, a screen jolt and sound.
- **Touch reactions**: different responses for the head, face, arms and body, and for tapping, petting, poking, holding,
  dragging and flinging.
- **Chat**: type or speak a message and get a spoken answer with matching moves.
- **Voice**: the device's own speech engine, with an Indian English voice chosen automatically where one exists.
- **Looks**: eye colour, flame colour, mouth style and six backgrounds, all remembered between visits.
- **Installable**: add it to the home screen, use it offline, and it updates itself when a connection returns.

## Characters

| Character | What it is | How it moves |
| --- | --- | --- |
| **Mitra the robot** | A round white flying robot with a glowing screen face. | Hovers on thrusters, leans into movement, arms ride on springs. |
| **Safety hero** | A worker in an orange suit, hard hat, visor and ear defenders. | Stands on the floor, poses with a full skeleton, flies on jet boots. |

Both respond to the same touches, reaction buttons, chat tags and powers. The safety hero's model is about 2 MB and is
only downloaded the first time it is chosen, so visitors who stay with Mitra never pay for it.

Choosing a character brings it in with a hero landing.

## Powers

| Power | Button | What happens |
| --- | --- | --- |
| **Hero landing** | arrow hitting the ground | Shoots up out of sight, drops back and slams down. The safety hero lands on one knee with a fist on the ground. A shock ring spreads across the floor and the stage jolts. |
| **Fly across** | rocket | Takes off to one side, crosses the screen far away, crosses again close to the camera, then returns and lands. |

Both work for both characters. They can also be started from chat (type "fly" or "hero landing") or from any reply
using the `[landing]` and `[flyby]` tags.

## Touch and mouse

Everything works the same with a mouse, a finger or a pen.

| Action | Reaction |
| --- | --- |
| Tap the head | Giggles and hops. |
| Tap the face | Startled blink. |
| Tap an arm | High five and a wave with that arm. |
| Tap the body | Thruster or jet-boot boost. |
| Double tap | Spins. |
| Tap five times quickly | Gets annoyed and shakes its head. |
| Press and hold | Winks. |
| Rub the top of the head | Purrs, with hearts. |
| Drag | Picks the character up and carries it. |
| Fling | Spins on release. |
| Move the pointer nearby | The head and eyes follow it. |
| Leave it alone for a while | Glances around, blinks, and eventually nods off. Any touch wakes it. |

## Reactions bar

The row of buttons under the character triggers a move directly: wave, hero landing, fly across, happy, love,
celebrate, dance, spin, think, surprised, wink, sad, angry and sleepy. On narrow screens the row scrolls sideways by
swipe, mouse wheel or click-and-drag.

All icons are drawn in the page rather than using emoji, so they look the same on every device.

## Chat

The chat is a scripted conversation engine in `js/brain.js`. It matches what you type against a list of topics and
answers with a line that can include moves. Nothing is sent anywhere.

It understands, among other things:

- greetings, how are you, goodbye, thanks and sorry
- "my name is ..." (and remembers it for the rest of the visit)
- who are you, what can you do, who made you
- jokes and fun facts
- dance, spin, wave, sing, jump, fly, hero landing
- compliments and insults
- the time and the date
- simple sums such as "12 times 8"
- a few Hindi words such as namaste, naach, shabash and dhanyavaad

Suggestion chips above the text box offer things to try, and change as the conversation goes on.

**Speaking instead of typing:** where the browser supports speech recognition, a microphone button appears. Your words
show up in the text box as you talk and are sent once, when you stop.

## Voice

The voice comes from the visitor's device, so it differs between browsers:

| Browser | Voice |
| --- | --- |
| Microsoft Edge (desktop) | Natural Indian English voice. Best result. |
| Chrome on Android | Indian English voice. |
| Chrome on desktop | Google voices; Indian English where available. |
| Safari on iPhone and Mac | Indian English voice if installed in system settings. |

Pitch and speed are nudged up a little by default for a lighter, friendlier sound, and vary slightly from sentence to
sentence so it does not sound flat. If a device has no voice at all, the character talks in beeps and the mouth still
moves.

The sound button in the header mutes both the voice and the sound effects.

## Settings

Open settings with the sliders button in the top right. Every choice is saved on the device.

| Setting | Options |
| --- | --- |
| Character | Mitra the robot, Safety hero |
| Background | Studio, Work site, Night city, Sunset, Space, Factory |
| Voice | Any voice installed on the device |
| Pitch and speed | Sliders, with a button to hear the result |
| Eye colour | Five presets or any colour |
| Flame colour | Five presets or any colour. Used for thrusters, jet boots and the shock ring. |
| Equalizer mouth | Robot only: bars instead of a mouth shape |

## Backgrounds

Backgrounds are drawn with CSS gradients and small inline drawings, so they add no downloads. The horizon is tied to
the 3D floor, so the character stands on the ground at any screen size.

To add one, give it a name, add a button with that name to the Background list in `index.html`, and add a block like
this to `css/style.css`:

```css
.stage[data-bg="beach"] {
  --sky: linear-gradient(180deg, #3aa0e8, #bfe6ff);   /* everything above the horizon */
  --floor: linear-gradient(180deg, #f1d9a0, #c9a465); /* everything below it */
  --skyline: url("...");                               /* optional strip that sits on the horizon */
}
```

## Install as an app, and offline use

- On Android and desktop Chrome or Edge, a banner offers to install the page as an app.
- On iPhone and iPad, the banner explains how: Share, then "Add to Home Screen".
- Once opened, the page keeps a saved copy and works without a connection.
- Whenever there is a connection, the page's own files are fetched fresh, so a new version shows on the next load.
- If the page was opened offline and the connection comes back, a banner offers to reload for the latest version.

## Run it locally

It is a static site with no build step. Serve this folder with any web server, for example:

```
npx serve .
```

Opening `index.html` straight from disk will not work, because browsers block module scripts on `file://`.

## Host it

Copy the folder to any static host. For GitHub Pages:

1. Push the folder's contents to a branch.
2. In the repository, open Settings, then Pages, and choose that branch.
3. Update the address in `index.html` (the canonical link and the sharing tags), `sitemap.xml` and `robots.txt`.

The page loads its 3D library from a public CDN, so the only thing hosted is this folder.

## Project layout

| Path | What is in it |
| --- | --- |
| `index.html` | The page: header, stage, reactions bar, chat, settings, sharing and search tags. |
| `css/style.css` | Layout, colours, backgrounds and responsive rules. |
| `js/main.js` | Wires everything together: touches, chat, settings, banners and the frame loop. |
| `js/bot.js` | The 3D scene, movement, gestures, powers, flames and floor effects. |
| `js/worker.js` | The safety hero: skeleton poses, expressions, blinking and mouth. |
| `js/face.js` | The robot's screen face, drawn by a shader. |
| `js/speech.js` | Speaking, voice choice and timing the mouth to the words. |
| `js/visemes.js` | Turns text into mouth shapes. |
| `js/brain.js` | What the character says back. |
| `js/interact.js` | Turns pointer input into taps, pets, pokes, drags and flings. |
| `js/sfx.js` | Sound effects, generated in the browser. |
| `js/icons.js` | The drawn icon set. |
| `sw.js` | Offline support. |
| `manifest.webmanifest`, `icons/` | App install details and icons. |
| `assets/` | The robot (`mascot.json` and textures) and the safety hero (`worker.glb`). |

## Make it yours

| What | Where |
| --- | --- |
| Name and answers | `js/brain.js` |
| Connect a chat service | set `CHAT_ENDPOINT` in `js/brain.js` to a URL that takes `{ message, name }` and returns `{ reply }` |
| Touch reactions and spoken lines | `onTouchEvent` in `js/main.js` |
| Robot gestures | `gesturePose` in `js/bot.js` |
| Safety hero poses | `POSES` in `js/worker.js` |
| Power timing and flight paths | `stepPower` in `js/bot.js` |
| Robot expressions | `EXPRESSIONS` in `js/face.js` |
| Safety hero expressions | `FACES` in `js/worker.js` |
| Icons | `js/icons.js` |
| Colours, layout and backgrounds | `css/style.css` |

### Tags

Put tags in square brackets inside any reply to trigger a move at that point in the sentence, for example
`Hello! [wave] Watch this. [landing]`. The tag is not spoken.

| Kind | Tags |
| --- | --- |
| Gestures | `wave` `nod` `shake` `celebrate` `think` `present` `point` `spin` `shrug` `dance` |
| Powers and moves | `landing` `flyby` `boost` `hop` |
| Expressions | `happy` `excited` `sad` `angry` `surprised` `sleepy` `thinking` `wink` `love` |

### Adding an answer

Each topic in `js/brain.js` is a pattern and one or more replies. One is picked at random:

```js
{ re: /\b(helmet|hard hat)\b/i, reply: ['Always wear it on site! [point] Safety first. [happy]'] },
```

### Using your own character

The safety hero is loaded from `assets/worker.glb`. A replacement needs the same bone names (`Hips`, `Spine`, `Neck`,
`Head`, `BrowL`, `BrowR`, and `Left`/`Right` versions of `Shoulder`, `UpperArm`, `LowerArm`, `Hand`, `Index`,
`Fingers`, `Thumb`, `UpperLeg`, `LowerLeg`, `Foot`) and these shape keys: `Blink`, `BlinkLeft`, `BlinkRight`,
`MouthOpen`. It should stand in a T-pose facing forward, about 1.1 units tall with its feet at the origin.

## Costs and privacy

- **Nothing here costs money to run.** The voice is the browser's own, the chat is scripted, the 3D library is open
  source, and the sound effects are generated in the page.
- **No keys or accounts** are needed or included.
- **Nothing you type or say is sent to a server** by this page. Settings are saved only on your device. Note that some
  browsers use their own online service for speech recognition when the microphone button is used.
- Connecting `CHAT_ENDPOINT` to a chat service of your own is optional, and any cost of that service is separate.

## Browser support

Current versions of Chrome, Edge, Safari and Firefox, on desktop and mobile. The page needs WebGL. Speaking by
microphone is available in Chrome, Edge and Safari. Firefox has no built-in Indian English voice on most systems.

## Other branches

- [`unity`](https://github.com/r2dapps/mascotbot/tree/unity): the Unity project.
- [`release`](https://github.com/r2dapps/mascotbot/tree/release): the Unity package, ready to install.

# Mitra · Mascot Bot (web demo)

A friendly flying mascot bot you can tap, pet, drag and chat with, running entirely in the browser.

**Live demo:** https://r2dapps.github.io/mascotbot/

## What it does

- **3D bot** with hover flight, thruster flames, a head that follows your pointer and arms on springs.
- **Screen face** with eyes, blinking, expressions and a mouth that lip syncs to whatever it says.
- **Touch reactions**: tap the head, face, arms or thrusters, double tap for a spin, pet the top of the head, poke it too many times, press and hold, drag it around and fling it.
- **Voice**: speaks through the browser's built-in speech engine and picks an Indian English voice when the device has one.
- **Chat**: type or speak a message and Mitra answers with gestures and expressions.
- **Responsive**: desktop, tablet and phone, portrait and landscape.
- **Installable**: can be added to the home screen as an app, works offline, and picks up new versions whenever it is opened with a connection.

## Run it locally

It is a static site with no build step. Serve this folder with any web server, for example:

```
npx serve .
```

Opening `index.html` straight from disk will not work, because browsers block module scripts on `file://`.

## Voice quality

The voice comes from the visitor's device, so it differs between browsers:

| Browser | Voice |
| --- | --- |
| Microsoft Edge (desktop) | Natural Indian English voice. Best result. |
| Chrome on Android | Indian English voice. |
| Chrome on desktop | Google voices; Indian English where available. |
| Safari on iPhone and Mac | Indian English voice if installed in system settings. |

The settings button lets you choose the voice and change pitch and speed.

## Make it yours

| What | Where |
| --- | --- |
| Name and answers | `js/brain.js` |
| Connect a chat service | set `CHAT_ENDPOINT` in `js/brain.js` to a URL that takes `{ message, name }` and returns `{ reply }` |
| Touch reactions and spoken lines | `onTouchEvent` in `js/main.js` |
| Gestures | `gesturePose` in `js/bot.js` |
| Expressions | `EXPRESSIONS` in `js/face.js` |
| Colours and layout | `css/style.css` |

Put tags in square brackets inside any reply to trigger a move at that point in the sentence, for example
`Hello! [wave] Watch this. [spin]`.

Gestures: `wave` `nod` `shake` `celebrate` `think` `present` `point` `spin` `shrug` `dance` `boost`
Expressions: `happy` `excited` `sad` `angry` `surprised` `sleepy` `thinking` `wink` `love`

## Other branches

- [`unity`](https://github.com/r2dapps/mascotbot/tree/unity): the Unity project.
- [`release`](https://github.com/r2dapps/mascotbot/tree/release): the Unity package, ready to install.

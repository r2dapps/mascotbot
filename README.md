# Invision XR Mascot Bot

A flying mascot robot you can drop into any VR, training or game project. It hovers, follows the
player, looks at them, gestures, shows emotions on its screen face and lip syncs to any audio or text.

Everything is procedural. The model has no bones, blend shapes or animation clips, and needs none.

- Unity 2021.3 or newer. Built-in pipeline and URP.
- No dependency on any XR toolkit: the bot follows `Camera.main`, which is the headset in every XR rig.

## Quick start

1. Install it, either way:
   - **Unity package file:** choose **Assets > Import Package > Custom Package**, pick
     `InvisionXR-MascotBot-1.0.0.unitypackage` and click Import. It lands in `Assets/InvisionXR/MascotBot`.
   - **Package Manager:** unzip `com.invisionxr.mascotbot-1.0.0.zip`, then use
     **Package Manager > + > Add package from disk** and pick its `package.json`
     (or drop the folder into your project's `Packages` folder).

   Use one or the other, not both.
2. Choose **Tools > Mascot Bot > Add Mascot Bot To Scene**.
3. Press Play. The bot flies to a spot beside the camera and looks at you.

To try everything without a headset, choose **Tools > Mascot Bot > Create Demo Scene** and press Play.
The demo has on-screen buttons for speech, expressions, gestures and flight.

The first time you add the bot, a prefab and its materials are saved to `Assets/MascotBot`.
Edit that prefab to change the bot everywhere.

## Using it from code

Everything goes through one component, `MascotBot`.

```csharp
using InvisionXR.Mascot;

public class Lesson : MonoBehaviour
{
    public MascotBot bot;
    public AudioClip introVoice;
    public Transform workbench;

    void Start()
    {
        // Text only: the mouth is animated from the words.
        bot.Say("Welcome to the training! [wave]");

        // Text with its recorded voice: the most accurate lip sync, plus word-by-word subtitles.
        bot.SayNext("Please walk to the workbench.", introVoice);

        // Audio only: the mouth follows the sound.
        // bot.Say(introVoice);

        bot.FlyTo(workbench);
        bot.Flight.onArrived.AddListener(() => bot.PointAt(workbench));
    }
}
```

| You want | Call |
| --- | --- |
| Speak text | `bot.Say("Hello")` |
| Speak a voice clip | `bot.Say(clip)` |
| Speak text with its voice clip | `bot.Say("Hello", clip)` |
| Queue a line after the current one | `bot.SayNext("And then...", clip)` |
| Stop talking | `bot.StopSpeaking()` |
| Show an emotion | `bot.SetExpression(MascotExpression.Happy, 3f)` |
| Play a gesture | `bot.Play(MascotGesture.Wave)` |
| Point at something | `bot.PointAt(target)` |
| Look at something | `bot.LookAt(position, 2f)` |
| Follow the player | `bot.FollowPlayer()` |
| Fly somewhere | `bot.FlyTo(position)` or `bot.FlyTo(transform)` |
| Fly a route | `bot.FlyAlong(points)` |
| Hover in place | `bot.Stay()` |

`SetExpression("happy")` and `Play("wave")` also take names, so they work from UnityEvents,
timelines, and dialogue data.

**Expressions:** Neutral, Happy, Excited, Sad, Angry, Surprised, Sleepy, Thinking, Wink.

**Gestures:** Wave, Nod, Shake, Celebrate, Think, Present, Point, Spin, Shrug.

## Lip sync

There are three ways to drive the mouth. They all work with no setup.

**Audio.** Anything that plays on the bot's `Voice` AudioSource moves the mouth: clips, streamed
text-to-speech, a microphone. The loudness opens the mouth and the tone shapes it. You do not have to
call `Say`; playing audio on that source is enough.

**Text.** `Say("some text")` converts the words to mouth shapes and plays them at a natural speaking
pace. Numbers are read as words. The rules are tuned for English; other languages and scripts still
produce convincing talking.

**Text and audio together.** `Say(text, clip)` uses the text for the shapes and the audio for timing,
so the lips match the words and close in the pauses. Silence at the start and end of the clip is
skipped when the clip's Load Type is *Decompress On Load*.

For audio that does not go through a Unity AudioSource (some voice chat SDKs), call
`bot.LipSync.FeedAmplitude(level)` every frame with a loudness from 0 to 1.

### Tags in text

Put gestures and expressions in square brackets. They are not spoken; they fire when the bot reaches
that point in the sentence.

```csharp
bot.Say("Great job! [celebrate] Now look over here. [point] This one is tricky. [thinking]");
```

Any gesture or expression name works. Your own tags arrive on `bot.Speech.onTag`.

### Subtitles and events

`MascotSpeech` has UnityEvents you can wire in the Inspector:

- `onLineStarted(text)` and `onLineFinished()`
- `onWord(word)` for each word as it is spoken
- `onSubtitle(textSoFar)` to drive a text field word by word
- `onTag(name)` and `onAllFinished()`

### Text to speech

The package does not include a voice. To have `Say("text")` speak aloud, derive from
`MascotTtsProvider`, return an `AudioClip` from your TTS service, and assign the component to
**Mascot Speech > Tts Provider**.

```csharp
public class MyTts : MascotTtsProvider
{
    public override IEnumerator Synthesize(string text, Action<AudioClip> onReady)
    {
        // Call your service, then:
        onReady(clip);   // or onReady(null) if it failed
        yield break;
    }
}
```

## Customising

Select the bot and change values in the Inspector. Nothing needs code.

| Component | What you can change |
| --- | --- |
| **Mascot Bot** | Idle glances, smiling on exclamation marks, text tags |
| **Mascot Flight** | Follow position (right / up / in front), how lazily it follows, speed, obstacle avoidance |
| **Mascot Motion** | Hover height and speed, lean into turns, look limits, arm springiness, talking motion |
| **Mascot Face** | Eye and mouth colours, glow, scanlines, eye size and spacing, blink timing, mouth style, default expression |
| **Mascot Lip Sync** | Sensitivity, how fast the mouth opens and closes, strength |
| **Mascot Speech** | Speaking speed, pause between lines, TTS provider |
| **Mascot Thruster** | Flame size, flicker, optional light |

The face shows in the editor without pressing Play, so colours and layout can be tuned live.
Scale the bot with the root transform.

**Mouth styles.** *Shape* is a line that opens into a mouth. *Bars* is an equalizer, like a voice
visualiser.

**Your own face.** Build a `FacePose` and call `bot.Face.SetCustomPose(pose)`.

**Render pipeline.** Materials are created for the pipeline active when the bot is first added.
After switching pipeline, run **Tools > Mascot Bot > Rebuild Materials For Current Render Pipeline**.

## Using a different model

The system works with any robot made of separate parts.

1. Put the model in the scene under an empty root object.
2. Select the root and choose **Tools > Mascot Bot > Set Up Selected Model As Mascot**.
3. On **Mascot Rig**, check the part lists and move the yellow (body) and cyan (shoulder) pivot gizmos.

Parts are found by name: an object with "face" in its name becomes the screen, "left" or "right" with
"hand" or "arm" become the arms, and everything else is the body. The face mesh should face the
model's local +Z.

## How it is put together

```
MascotBot (root)          MascotBot, MascotRig, MascotFlight, MascotMotion,
                          MascotFace, MascotLipSync, MascotSpeech, MascotThruster
  Model                   the FBX: head, face, back, exhaust, two arms
  Voice                   AudioSource (3D)
  Nozzle_L / Nozzle_R     flame positions
```

- `MascotFlight` moves the root through the world.
- `MascotMotion` poses the parts around pivots every frame: hover, lean, look-at, arm springs, gestures.
- `MascotFace` drives the `MascotBot/Face` shader, which draws the eyes and mouth on the visor.
- `MascotLipSync` produces the mouth shape; `MascotSpeech` queues lines and fires events.

## Notes

- Audio analysis uses `AudioSource.GetOutputData`, which is not available on WebGL. Text lip sync
  works everywhere.
- The face and flame shaders are unlit and support single-pass instanced stereo.
- `MascotDemoPanel` is an editor testing aid. Remove it from shipping scenes.

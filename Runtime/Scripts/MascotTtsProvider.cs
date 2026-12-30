using System;
using System.Collections;
using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>
    /// Optional bridge to a text-to-speech service. Derive from this, add it to the bot and assign it on
    /// <see cref="MascotSpeech"/>; then <c>Say("some text")</c> speaks with a real voice.
    /// Without a provider, text-only lines still animate the mouth silently.
    /// </summary>
    public abstract class MascotTtsProvider : MonoBehaviour
    {
        /// <summary>
        /// Turn text into audio. Call <paramref name="onReady"/> with the clip when done,
        /// or with null if it failed (the bot then mouths the line silently).
        /// </summary>
        public abstract IEnumerator Synthesize(string text, Action<AudioClip> onReady);
    }
}

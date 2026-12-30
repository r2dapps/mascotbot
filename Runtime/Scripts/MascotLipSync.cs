using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>
    /// Works out the mouth shape every frame. It listens to an AudioSource, follows a text timeline,
    /// or does both at once (text gives the shapes, audio gives the timing and loudness).
    /// Anything played on the AudioSource moves the mouth automatically; no call is needed.
    /// </summary>
    [DisallowMultipleComponent]
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Lip Sync")]
    public class MascotLipSync : MonoBehaviour
    {
        [Tooltip("The voice. Any clip, streamed audio or microphone feed played here drives the mouth.")]
        public AudioSource audioSource;

        [Tooltip("Listen to the audio source. Turn off to drive the mouth from text only.")]
        public bool listenToAudio = true;

        [Tooltip("Quietest level treated as speech. Raise it if background noise moves the mouth.")]
        [Range(0.0001f, 0.05f)] public float noiseFloor = 0.002f;

        [Tooltip("How fast the mouth opens.")]
        [Min(1f)] public float attack = 32f;
        [Tooltip("How fast the mouth closes.")]
        [Min(1f)] public float release = 16f;

        [Tooltip("Overall mouth movement. 1 is natural, higher is more exaggerated.")]
        [Range(0.2f, 2f)] public float strength = 1f;

        /// <summary>Mouth opening, 0 (closed) to 1 (wide open).</summary>
        public float Open { get; private set; }

        /// <summary>Mouth width, 0 (pursed, "oo") to 1 (wide, "ee"). 0.5 is relaxed.</summary>
        public float Width { get; private set; } = 0.5f;

        /// <summary>How loud the voice is right now, 0..1. Useful for driving body movement.</summary>
        public float Energy { get; private set; }

        /// <summary>The viseme being shown when a text timeline is playing.</summary>
        public Viseme CurrentViseme { get; private set; }

        /// <summary>True while there is something to lip sync: audio playing or a text timeline running.</summary>
        public bool IsActive { get; private set; }

        /// <summary>Seconds into the current text timeline.</summary>
        public float TimelineTime => _time;

        public bool HasTimeline => _track != null;

        const int SampleCount = 256;
        readonly float[] _samples = new float[SampleCount];
        readonly float[] _spectrum = new float[SampleCount];

        VisemeTrack _track;
        bool _trackFollowsAudio;
        int _cursor;
        float _time;
        float _peak = 0.05f;
        float _loudness;
        float _spectralWidth = 0.5f;
        float _fedAmplitude;
        float _fedUntil = -1f;

        /// <summary>
        /// Starts a text timeline. With followAudio the timeline uses the audio source's playback position,
        /// so pausing or seeking the audio keeps the mouth in step.
        /// </summary>
        public void PlayTrack(VisemeTrack track, bool followAudio)
        {
            _track = track;
            _trackFollowsAudio = followAudio;
            _cursor = 0;
            _time = 0f;
        }

        public void StopTrack()
        {
            _track = null;
            CurrentViseme = Viseme.Sil;
        }

        /// <summary>
        /// Feed loudness (0..1) from your own audio pipeline, for voice chat or audio that does not
        /// go through a Unity AudioSource. Call it every frame while the voice is active.
        /// </summary>
        public void FeedAmplitude(float amplitude01)
        {
            _fedAmplitude = Mathf.Clamp01(amplitude01);
            _fedUntil = Time.time + 0.15f;
        }

        void OnDisable()
        {
            Open = 0f;
            Energy = 0f;
            Width = 0.5f;
            IsActive = false;
        }

        void Update()
        {
            float dt = Time.deltaTime;
            if (dt <= 0f) return;

            bool audioPlaying = listenToAudio && audioSource != null && audioSource.isPlaying;
            bool fed = Time.time < _fedUntil;
            bool hearing = false;

            if (fed)
            {
                _loudness = _fedAmplitude;
                _spectralWidth = 0.5f + (Mathf.PerlinNoise(Time.time * 7f, 0.5f) - 0.5f) * 0.8f;
                hearing = true;
            }
            else if (audioPlaying)
            {
                Analyse();
                hearing = true;
            }
            else
            {
                _loudness = 0f;
            }

            float targetOpen = 0f;
            float targetWidth = 0.5f;

            if (_track != null)
            {
                if (_trackFollowsAudio && audioSource != null && audioSource.isPlaying) _time = audioSource.time;
                else _time += dt;

                _track.Sample(_time, ref _cursor, out float o, out float w, out Viseme v);
                CurrentViseme = v;
                targetWidth = w;

                if (hearing)
                {
                    // Text shapes the mouth, the voice decides how far it opens and when it shuts.
                    float gate = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.04f, 0.22f, _loudness));
                    targetOpen = Mathf.Max(o, 0.12f * gate) * Mathf.Lerp(0.65f, 1.1f, _loudness) * gate;
                }
                else
                {
                    targetOpen = o;
                }
            }
            else if (hearing)
            {
                targetOpen = Mathf.Pow(_loudness, 0.75f);
                targetWidth = _spectralWidth;
            }

            targetOpen = Mathf.Clamp01(targetOpen * strength);

            float k = targetOpen > Open ? attack : release;
            Open = Mathf.Lerp(Open, targetOpen, 1f - Mathf.Exp(-k * dt));
            Width = Mathf.Lerp(Width, targetWidth, 1f - Mathf.Exp(-18f * dt));

            float energyTarget = hearing ? _loudness : (_track != null ? Open : 0f);
            Energy = Mathf.Lerp(Energy, energyTarget, 1f - Mathf.Exp(-12f * dt));

            IsActive = hearing || _track != null || Open > 0.02f;
        }

        void Analyse()
        {
            audioSource.GetOutputData(_samples, 0);
            float sum = 0f;
            for (int i = 0; i < SampleCount; i++) sum += _samples[i] * _samples[i];
            float rms = Mathf.Sqrt(sum / SampleCount);

            // Follow the loudest recent level so quiet and loud voices both use the full mouth range.
            _peak = Mathf.Max(rms, _peak * Mathf.Exp(-0.35f * Time.deltaTime));
            _peak = Mathf.Max(_peak, noiseFloor * 4f);
            _loudness = rms <= noiseFloor ? 0f : Mathf.Clamp01(rms / _peak);

            if (_track != null || _loudness <= 0f) return;

            // No text: guess the shape from the sound. Bright sounds ("ee", "s") widen the mouth,
            // dark sounds ("oo", "oh") purse it.
            audioSource.GetSpectrumData(_spectrum, 0, FFTWindow.Hanning);
            float binHz = AudioSettings.outputSampleRate * 0.5f / SampleCount;
            float low = 0f, mid = 0f, high = 0f;
            for (int i = 1; i < SampleCount; i++)
            {
                float hz = i * binHz;
                if (hz > 8000f) break;
                float e = _spectrum[i];
                if (hz < 700f) low += e;
                else if (hz < 2400f) mid += e;
                else high += e;
            }
            float total = low + mid + high;
            if (total > 1e-7f)
            {
                float bright = (mid * 0.8f + high * 2.2f - low * 0.7f) / total;
                _spectralWidth = Mathf.Clamp01(0.5f + bright * 0.55f);
            }
        }
    }
}

using System;
using System.Collections;
using System.Collections.Generic;
using System.Text;
using UnityEngine;
using UnityEngine.Events;

namespace InvisionXR.Mascot
{
    [Serializable] public class MascotTextEvent : UnityEvent<string> { }

    /// <summary>
    /// Makes the bot talk. Give it text, an audio clip, or both; lines queue up and play in order.
    /// Text may contain tags in square brackets, for example
    /// <c>"Hello! [wave] Welcome to the course. [happy]"</c>. Tags are not spoken; they fire
    /// <see cref="onTag"/> at that point in the sentence (MascotBot turns them into gestures and expressions).
    /// </summary>
    [DisallowMultipleComponent]
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Speech")]
    public class MascotSpeech : MonoBehaviour
    {
        public AudioSource audioSource;

        [Tooltip("Optional. Converts text to a voice clip when a line has no audio.")]
        public MascotTtsProvider ttsProvider;

        [Tooltip("Speaking speed for lines with no audio. 1 is a normal pace.")]
        [Range(0.4f, 2.5f)] public float speechRate = 1f;

        [Tooltip("Pause between queued lines, in seconds.")]
        [Min(0f)] public float gapBetweenLines = 0.25f;

        [Tooltip("Skip silence at the start and end of clips when lining text up with audio.")]
        public bool trimSilence = true;

        [Header("Events")]
        [Tooltip("A line starts. Gives the full text (without tags).")]
        public MascotTextEvent onLineStarted = new MascotTextEvent();
        [Tooltip("Each word as it is spoken.")]
        public MascotTextEvent onWord = new MascotTextEvent();
        [Tooltip("The text spoken so far. Hook this to a text field for word-by-word subtitles.")]
        public MascotTextEvent onSubtitle = new MascotTextEvent();
        [Tooltip("A [tag] in the text was reached.")]
        public MascotTextEvent onTag = new MascotTextEvent();
        public UnityEvent onLineFinished = new UnityEvent();
        [Tooltip("Everything queued has been said.")]
        public UnityEvent onAllFinished = new UnityEvent();

        /// <summary>True while a line is being spoken or is waiting in the queue.</summary>
        public bool IsSpeaking => _running;

        /// <summary>The line being spoken right now, without tags.</summary>
        public string CurrentText { get; private set; } = string.Empty;

        public int QueuedLines => _queue.Count;

        struct Line
        {
            public string text;
            public AudioClip clip;
        }

        struct Tag
        {
            public int index;
            public string name;
        }

        readonly Queue<Line> _queue = new Queue<Line>();
        readonly List<Tag> _tags = new List<Tag>();
        MascotLipSync _lipSync;
        Coroutine _runner;
        bool _running;

        void Awake()
        {
            _lipSync = GetComponent<MascotLipSync>();
            if (audioSource == null && _lipSync != null) audioSource = _lipSync.audioSource;
        }

        void OnDisable()
        {
            Stop();
        }

        /// <summary>Speak text. The mouth is animated from the words; a TTS provider adds a voice if assigned.</summary>
        public void Say(string text)
        {
            Say(text, null, true);
        }

        /// <summary>Play a voice clip. The mouth follows the sound.</summary>
        public void Say(AudioClip clip)
        {
            Say(null, clip, true);
        }

        /// <summary>
        /// Speak text along with its recorded audio: the most accurate lip sync.
        /// With interrupt off the line waits for the current one to finish.
        /// </summary>
        public void Say(string text, AudioClip clip, bool interrupt = true)
        {
            if (string.IsNullOrEmpty(text) && clip == null) return;
            if (interrupt) Stop();
            _queue.Enqueue(new Line { text = text, clip = clip });
            if (!_running && isActiveAndEnabled)
            {
                _running = true;
                _runner = StartCoroutine(Run());
            }
        }

        /// <summary>Add a line after whatever is already being said.</summary>
        public void Enqueue(string text, AudioClip clip = null)
        {
            Say(text, clip, false);
        }

        /// <summary>Stop talking and clear the queue.</summary>
        public void Stop()
        {
            _queue.Clear();
            if (_runner != null) StopCoroutine(_runner);
            _runner = null;
            bool was = _running;
            _running = false;
            if (audioSource != null && audioSource.isPlaying) audioSource.Stop();
            if (_lipSync != null) _lipSync.StopTrack();
            CurrentText = string.Empty;
            if (was) onLineFinished.Invoke();
        }

        IEnumerator Run()
        {
            while (_queue.Count > 0)
            {
                Line line = _queue.Dequeue();
                yield return Speak(line);
                onLineFinished.Invoke();
                if (_queue.Count > 0 && gapBetweenLines > 0f) yield return new WaitForSeconds(gapBetweenLines);
            }
            _running = false;
            _runner = null;
            CurrentText = string.Empty;
            onAllFinished.Invoke();
        }

        IEnumerator Speak(Line line)
        {
            string text = StripTags(line.text, _tags);
            AudioClip clip = line.clip;
            CurrentText = text;

            if (clip == null && ttsProvider != null && text.Length > 0)
            {
                bool done = false;
                yield return ttsProvider.Synthesize(text, c => { clip = c; done = true; });
                // Providers that call back later than their coroutine ends.
                float waited = 0f;
                while (!done && waited < 20f) { waited += Time.unscaledDeltaTime; yield return null; }
            }

            VisemeTrack track = text.Length > 0 ? TextToVisemes.Build(text, speechRate) : null;
            if (track != null && track.keys.Count == 0) track = null;

            onLineStarted.Invoke(text);
            int nextWord = 0;
            int nextTag = 0;

            if (clip != null && audioSource != null)
            {
                if (track != null)
                {
                    float start = 0f, end = clip.length;
                    if (trimSilence) FindSpeechBounds(clip, ref start, ref end);
                    track.Fit(start, end);
                    if (_lipSync != null) _lipSync.PlayTrack(track, true);
                }

                audioSource.clip = clip;
                audioSource.time = 0f;
                audioSource.Play();

                float guard = 0f;
                float last = 0f;
                while (true)
                {
                    float now = audioSource.isPlaying ? audioSource.time : last;
                    last = Mathf.Max(last, now);
                    FireMarks(track, text, last, ref nextWord, ref nextTag);
                    guard += Time.unscaledDeltaTime;
                    if (!audioSource.isPlaying && guard > 0.15f && !AudioListener.pause && Time.timeScale > 0f) break;
                    if (audioSource.clip != clip) break;
                    yield return null;
                }
            }
            else if (track != null)
            {
                if (_lipSync != null) _lipSync.PlayTrack(track, false);
                float t = 0f;
                float length = track.duration + 0.1f;
                while (t < length)
                {
                    FireMarks(track, text, t, ref nextWord, ref nextTag);
                    t += Time.deltaTime;
                    yield return null;
                }
            }

            // Anything left: trailing tags and the complete subtitle.
            FireMarks(track, text, float.MaxValue, ref nextWord, ref nextTag);
            while (nextTag < _tags.Count) onTag.Invoke(_tags[nextTag++].name);
            if (_lipSync != null) _lipSync.StopTrack();
        }

        void FireMarks(VisemeTrack track, string text, float time, ref int nextWord, ref int nextTag)
        {
            if (track == null)
            {
                // No words to time against: tags fire straight away.
                while (nextTag < _tags.Count) onTag.Invoke(_tags[nextTag++].name);
                return;
            }

            // Tags placed before the next word fire just before that word.
            while (nextWord < track.words.Count && track.words[nextWord].time <= time)
            {
                WordMark w = track.words[nextWord];
                while (nextTag < _tags.Count && _tags[nextTag].index <= w.startIndex) onTag.Invoke(_tags[nextTag++].name);
                onWord.Invoke(w.word);
                onSubtitle.Invoke(text.Substring(0, Mathf.Min(text.Length, w.endIndex)));
                nextWord++;
            }
        }

        /// <summary>Removes [tags] from text and reports where each one was.</summary>
        static string StripTags(string source, List<Tag> tags)
        {
            tags.Clear();
            if (string.IsNullOrEmpty(source)) return string.Empty;
            if (source.IndexOf('[') < 0) return source.Trim();

            StringBuilder sb = new StringBuilder(source.Length);
            int i = 0;
            while (i < source.Length)
            {
                char c = source[i];
                if (c == '[')
                {
                    int close = source.IndexOf(']', i + 1);
                    if (close > i)
                    {
                        string name = source.Substring(i + 1, close - i - 1).Trim();
                        if (name.Length > 0) tags.Add(new Tag { index = sb.Length, name = name });
                        i = close + 1;
                        // Avoid a double space where the tag was.
                        if (i < source.Length && source[i] == ' ' && sb.Length > 0 && sb[sb.Length - 1] == ' ') i++;
                        continue;
                    }
                }
                sb.Append(c);
                i++;
            }

            // Leading spaces shift every index, so trim by hand.
            int lead = 0;
            while (lead < sb.Length && char.IsWhiteSpace(sb[lead])) lead++;
            if (lead > 0)
            {
                sb.Remove(0, lead);
                for (int t = 0; t < tags.Count; t++)
                {
                    Tag tag = tags[t];
                    tag.index = Mathf.Max(0, tag.index - lead);
                    tags[t] = tag;
                }
            }
            return sb.ToString().TrimEnd();
        }

        static float[] _scan;

        /// <summary>Finds where the voice actually starts and stops inside a clip.</summary>
        static void FindSpeechBounds(AudioClip clip, ref float start, ref float end)
        {
            if (clip.loadType != AudioClipLoadType.DecompressOnLoad || clip.loadState != AudioDataLoadState.Loaded) return;

            int channels = Mathf.Max(1, clip.channels);
            int window = Mathf.Min(clip.samples, clip.frequency * 2);
            if (window < 64) return;
            if (_scan == null || _scan.Length != window * channels) _scan = new float[window * channels];
            const float threshold = 0.02f;

            try
            {
                if (clip.GetData(_scan, 0))
                {
                    for (int i = 0; i < _scan.Length; i++)
                    {
                        if (Mathf.Abs(_scan[i]) > threshold)
                        {
                            start = (i / channels) / (float)clip.frequency;
                            break;
                        }
                    }
                }

                int offset = clip.samples - window;
                if (clip.GetData(_scan, offset))
                {
                    for (int i = _scan.Length - 1; i >= 0; i--)
                    {
                        if (Mathf.Abs(_scan[i]) > threshold)
                        {
                            end = (offset + i / channels) / (float)clip.frequency;
                            break;
                        }
                    }
                }
            }
            catch (Exception)
            {
                // Clip data is not readable (streaming or compressed in memory): use the full length.
            }

            if (end - start < 0.1f)
            {
                start = 0f;
                end = clip.length;
            }
        }
    }
}

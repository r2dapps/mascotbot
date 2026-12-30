using System;
using System.Collections.Generic;
using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>
    /// The one component you talk to. Everything the bot can do is a method here:
    /// <code>
    /// bot.Say("Welcome to the training! [wave]");
    /// bot.Say("Please pick up the wrench.", voiceClip);
    /// bot.SetExpression(MascotExpression.Happy, 3f);
    /// bot.Play(MascotGesture.Nod);
    /// bot.FlyTo(workbench.position);
    /// bot.FollowPlayer();
    /// </code>
    /// </summary>
    [DisallowMultipleComponent]
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Bot")]
    public class MascotBot : MonoBehaviour
    {
        [Header("Behaviour")]
        [Tooltip("Glance around and react a little when nothing else is happening.")]
        public bool idleLife = true;

        [Tooltip("Seconds between idle moments (shortest, longest).")]
        public Vector2 idleInterval = new Vector2(5f, 11f);

        [Tooltip("Smile on lines ending with an exclamation mark.")]
        public bool smileOnExclamation = true;

        [Tooltip("Gestures bring a matching face: a wave smiles, thinking looks thoughtful.")]
        public bool expressiveGestures = true;

        [Tooltip("Let [tags] inside spoken text trigger gestures and expressions, e.g. \"Hi! [wave] [happy]\".")]
        public bool useTextTags = true;

        [Tooltip("Start next to the player instead of flying in from wherever the bot was placed.")]
        public bool snapToPlayerOnStart = false;

        public MascotRig Rig { get; private set; }
        public MascotFlight Flight { get; private set; }
        public MascotMotion Motion { get; private set; }
        public MascotFace Face { get; private set; }
        public MascotSpeech Speech { get; private set; }
        public MascotLipSync LipSync { get; private set; }

        /// <summary>True while the bot is talking.</summary>
        public bool IsSpeaking => Speech != null && Speech.IsSpeaking;

        float _nextIdle;
        bool _smiling;

        void Awake()
        {
            Rig = GetComponent<MascotRig>();
            Flight = GetComponent<MascotFlight>();
            Motion = GetComponent<MascotMotion>();
            Face = GetComponentInChildren<MascotFace>(true);
            Speech = GetComponent<MascotSpeech>();
            LipSync = GetComponent<MascotLipSync>();
        }

        void OnEnable()
        {
            if (Speech != null)
            {
                Speech.onTag.AddListener(HandleTag);
                Speech.onLineStarted.AddListener(HandleLineStarted);
                Speech.onLineFinished.AddListener(HandleLineFinished);
            }
            ScheduleIdle();
        }

        void OnDisable()
        {
            if (Speech != null)
            {
                Speech.onTag.RemoveListener(HandleTag);
                Speech.onLineStarted.RemoveListener(HandleLineStarted);
                Speech.onLineFinished.RemoveListener(HandleLineFinished);
            }
        }

        void Start()
        {
            if (snapToPlayerOnStart && Flight != null && Flight.mode == FlightMode.Follow) Flight.SnapToFollowPoint();
        }

        // ---------------------------------------------------------------- Speech

        /// <summary>Speak text. The mouth is animated from the words. Interrupts the current line.</summary>
        public void Say(string text)
        {
            if (Speech != null) Speech.Say(text);
        }

        /// <summary>Play a voice clip with lip sync taken from the sound.</summary>
        public void Say(AudioClip clip)
        {
            if (Speech != null) Speech.Say(clip);
        }

        /// <summary>Speak text with its recorded voice. Best lip sync, plus word-by-word subtitles.</summary>
        public void Say(string text, AudioClip clip)
        {
            if (Speech != null) Speech.Say(text, clip, true);
        }

        /// <summary>Add a line to say after the current one.</summary>
        public void SayNext(string text, AudioClip clip = null)
        {
            if (Speech != null) Speech.Enqueue(text, clip);
        }

        public void StopSpeaking()
        {
            if (Speech != null) Speech.Stop();
        }

        // ------------------------------------------------------------ Expression

        /// <summary>Show an expression. With holdSeconds above zero, return to the default afterwards.</summary>
        public void SetExpression(MascotExpression expression, float holdSeconds = 0f)
        {
            if (Face != null) Face.SetExpression(expression, holdSeconds);
        }

        /// <summary>Show an expression by name ("happy", "sad"...). Handy for UnityEvents and data files.</summary>
        public void SetExpression(string expressionName)
        {
            if (Enum.TryParse(expressionName, true, out MascotExpression e)) SetExpression(e);
            else Debug.LogWarning($"MascotBot: unknown expression '{expressionName}'.", this);
        }

        // --------------------------------------------------------------- Gesture

        public void Play(MascotGesture gesture, bool mirror = false)
        {
            if (Motion == null) return;
            Motion.Play(gesture, mirror);

            if (!expressiveGestures || Face == null || Face.Expression != Face.defaultExpression) return;
            float hold = MascotMotion.DurationOf(gesture);
            switch (gesture)
            {
                case MascotGesture.Wave: Face.SetExpression(MascotExpression.Happy, hold); break;
                case MascotGesture.Celebrate: Face.SetExpression(MascotExpression.Excited, hold); break;
                case MascotGesture.Spin: Face.SetExpression(MascotExpression.Excited, hold); break;
                case MascotGesture.Think: Face.SetExpression(MascotExpression.Thinking, hold); break;
            }
        }

        /// <summary>Play a gesture by name ("wave", "nod"...).</summary>
        public void Play(string gestureName)
        {
            if (Enum.TryParse(gestureName, true, out MascotGesture g)) Play(g);
            else Debug.LogWarning($"MascotBot: unknown gesture '{gestureName}'.", this);
        }

        /// <summary>Point an arm at something and look at it.</summary>
        public void PointAt(Vector3 worldPosition, float seconds = 2.2f)
        {
            if (Motion != null) Motion.PointAt(worldPosition, seconds);
        }

        public void PointAt(Transform target)
        {
            if (target != null) PointAt(target.position);
        }

        /// <summary>Look at a point for a while.</summary>
        public void LookAt(Vector3 worldPosition, float seconds = 2f)
        {
            if (Motion != null) Motion.LookAtPoint(worldPosition, seconds);
        }

        /// <summary>Keep looking at this transform. Pass null to look at the player again.</summary>
        public void LookAt(Transform target)
        {
            if (Motion != null) Motion.lookTarget = target;
        }

        // ---------------------------------------------------------------- Flight

        /// <summary>Hover beside the player (the main camera) and follow them around.</summary>
        public void FollowPlayer()
        {
            if (Flight != null) Flight.Follow();
        }

        public void Follow(Transform target)
        {
            if (Flight != null) Flight.Follow(target);
        }

        public void FlyTo(Vector3 worldPosition)
        {
            if (Flight != null) Flight.FlyTo(worldPosition);
        }

        public void FlyTo(Transform destination)
        {
            if (Flight != null) Flight.FlyTo(destination);
        }

        public void FlyAlong(IEnumerable<Vector3> points)
        {
            if (Flight != null) Flight.FlyAlong(points);
        }

        /// <summary>Stop and hover right here.</summary>
        public void Stay()
        {
            if (Flight != null) Flight.Stay();
        }

        // ------------------------------------------------------------- Internals

        void HandleTag(string tag)
        {
            if (!useTextTags) return;
            if (Enum.TryParse(tag, true, out MascotGesture g) && g != MascotGesture.None) Play(g);
            else if (Enum.TryParse(tag, true, out MascotExpression e)) SetExpression(e, 4f);
        }

        void HandleLineStarted(string text)
        {
            if (!smileOnExclamation || Face == null || string.IsNullOrEmpty(text)) return;
            if (text.TrimEnd().EndsWith("!") && Face.Expression == Face.defaultExpression)
            {
                Face.SetExpression(MascotExpression.Happy);
                _smiling = true;
            }
        }

        void HandleLineFinished()
        {
            if (_smiling && Face != null && Face.Expression == MascotExpression.Happy) Face.SetExpression(Face.defaultExpression);
            _smiling = false;
            ScheduleIdle();
        }

        void ScheduleIdle()
        {
            _nextIdle = Time.time + UnityEngine.Random.Range(idleInterval.x, Mathf.Max(idleInterval.x, idleInterval.y));
        }

        void Update()
        {
            if (!idleLife || Time.time < _nextIdle) return;
            ScheduleIdle();
            if (IsSpeaking || Motion == null || Motion.IsGesturing) return;
            if (Flight != null && Flight.Velocity.magnitude > 0.4f) return;

            float roll = UnityEngine.Random.value;
            if (roll < 0.6f)
            {
                // Glance somewhere, the way anyone waiting does.
                Vector2 away = new Vector2(UnityEngine.Random.Range(-45f, 45f), UnityEngine.Random.Range(-12f, 20f));
                Motion.Glance(away, UnityEngine.Random.Range(0.8f, 1.8f));
            }
            else if (roll < 0.8f)
            {
                if (Face != null) Face.Blink(2);
            }
            else if (Face != null && Face.Expression == Face.defaultExpression)
            {
                Face.SetExpression(MascotExpression.Happy, 1.6f);
            }
        }
    }
}

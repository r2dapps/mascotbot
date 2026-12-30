using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>
    /// Brings the body to life without animation clips: hover bob, banking into turns, looking at the player,
    /// arms that drag and settle with springs, talking motion, and gestures.
    /// </summary>
    [DisallowMultipleComponent]
    [DefaultExecutionOrder(50)]
    [RequireComponent(typeof(MascotRig))]
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Motion")]
    public class MascotMotion : MonoBehaviour
    {
        [Header("Hover")]
        [Tooltip("How far the body bobs up and down, in metres.")]
        [Min(0f)] public float hoverAmplitude = 0.022f;
        [Tooltip("Bobs per second.")]
        [Min(0f)] public float hoverFrequency = 0.42f;
        [Tooltip("Small sideways drift so the hover never looks mechanical.")]
        [Min(0f)] public float hoverDrift = 0.008f;
        [Tooltip("Small random tilts while idle, in degrees.")]
        [Min(0f)] public float idleSway = 2.2f;

        [Header("Flight lean")]
        [Tooltip("Degrees of roll per m/s of sideways speed.")]
        public float bankPerSpeed = 14f;
        [Tooltip("Degrees of forward pitch per m/s of forward speed.")]
        public float leanPerSpeed = 10f;
        [Min(0f)] public float maxLean = 28f;

        [Header("Look at")]
        public bool lookAtTarget = true;
        [Tooltip("What to look at. Leave empty to use the flight target or the main camera.")]
        public Transform lookTarget;
        [Range(0f, 80f)] public float maxLookYaw = 38f;
        [Range(0f, 60f)] public float maxLookPitch = 26f;
        [Min(0.1f)] public float lookSpeed = 6f;
        [Tooltip("How far (degrees) beyond the head turn the eyes can travel on the screen.")]
        [Min(1f)] public float eyeRange = 35f;

        [Header("Arms")]
        [Tooltip("Idle arm movement in degrees.")]
        [Min(0f)] public float armIdle = 4f;
        [Tooltip("How much arms trail behind when flying.")]
        [Min(0f)] public float armDrag = 14f;
        [Min(1f)] public float armStiffness = 70f;
        [Min(0f)] public float armDamping = 9f;
        [Tooltip("Largest outward angle the arms may open, in degrees.")]
        [Range(10f, 120f)] public float maxArmFlap = 95f;
        [Tooltip("Largest forward swing, in degrees. Keep it small on models whose arms would cross the face.")]
        [Range(0f, 90f)] public float maxForwardSwing = 20f;

        [Header("Talking")]
        [Tooltip("Body and arms move along with speech.")]
        public bool animateWhileTalking = true;
        [Range(0f, 2f)] public float talkIntensity = 1f;

        /// <summary>Where the eyes should point relative to the head, -1..1 on each axis (x = bot's right, y = up).</summary>
        public Vector2 GazeOffset { get; private set; }

        /// <summary>The gesture that is playing, or None.</summary>
        public MascotGesture CurrentGesture => _gesture;

        public bool IsGesturing => _gesture != MascotGesture.None;

        MascotRig _rig;
        MascotFlight _flight;
        MascotLipSync _lipSync;

        Vector3 _lastPos;
        Vector3 _estVelocity;
        float _lookYaw, _lookPitch;
        float _roll, _pitch;
        float _seed;
        float _talk;

        Spring _lSwing, _lFlap, _lReach, _rSwing, _rFlap, _rReach;

        MascotGesture _gesture = MascotGesture.None;
        float _gestureTime, _gestureDuration;
        bool _gestureMirror;

        bool _hasLookPoint;
        Vector3 _lookPoint;
        float _lookPointUntil;

        Vector2 _glance;
        float _glanceUntil;

        struct Spring
        {
            public float x, v;

            public void Step(float target, float k, float d, float dt)
            {
                v += (k * (target - x) - d * v) * dt;
                x += v * dt;
            }
        }

        struct GesturePose
        {
            // swing: forward/back around the shoulder. flap: opening outward. reach: sweeping the opened arm forward.
            public float lSwing, lFlap, lReach, rSwing, rFlap, rReach;
            public Vector3 bodyEuler;
            public Vector3 bodyPos;
            public float weight;
            public float spin;
        }

        void Awake()
        {
            _rig = GetComponent<MascotRig>();
            _flight = GetComponent<MascotFlight>();
            _lipSync = GetComponent<MascotLipSync>();
            _seed = Random.value * 100f;
            _lastPos = transform.position;
        }

        void OnDisable()
        {
            if (_rig != null) _rig.ResetPose();
        }

        /// <summary>Plays a gesture. Set mirror to use the other arm.</summary>
        public void Play(MascotGesture gesture, bool mirror = false)
        {
            _gesture = gesture;
            _gestureTime = 0f;
            _gestureMirror = mirror;
            _gestureDuration = DurationOf(gesture);
        }

        /// <summary>Stops the current gesture and eases back to idle.</summary>
        public void StopGesture()
        {
            _gesture = MascotGesture.None;
        }

        /// <summary>Points an arm at a world position and looks at it.</summary>
        public void PointAt(Vector3 worldPosition, float seconds = 2.2f)
        {
            Vector3 local = transform.InverseTransformPoint(worldPosition);
            Play(MascotGesture.Point, local.x < 0f);
            _gestureDuration = Mathf.Max(0.8f, seconds);
            LookAtPoint(worldPosition, seconds);
        }

        /// <summary>Looks at a world position for a while, then returns to the normal look target.</summary>
        public void LookAtPoint(Vector3 worldPosition, float seconds = 2f)
        {
            _hasLookPoint = true;
            _lookPoint = worldPosition;
            _lookPointUntil = Time.time + seconds;
        }

        /// <summary>Briefly glances away by the given angles (degrees: x = to the bot's right, y = up).</summary>
        public void Glance(Vector2 angles, float seconds = 1.2f)
        {
            _glance = angles;
            _glanceUntil = Time.time + seconds;
        }

        public static float DurationOf(MascotGesture g)
        {
            switch (g)
            {
                case MascotGesture.Wave: return 2.4f;
                case MascotGesture.Nod: return 1.1f;
                case MascotGesture.Shake: return 1.2f;
                case MascotGesture.Celebrate: return 2.2f;
                case MascotGesture.Think: return 2.8f;
                case MascotGesture.Present: return 2.4f;
                case MascotGesture.Point: return 2.2f;
                case MascotGesture.Spin: return 1.1f;
                case MascotGesture.Shrug: return 1.5f;
                default: return 0f;
            }
        }

        void LateUpdate()
        {
            float dt = Mathf.Min(Time.deltaTime, 1f / 20f);
            if (dt <= 0f) return;
            float t = Time.time + _seed;

            // Velocity in the bot's own frame.
            Vector3 worldVel;
            if (_flight != null && _flight.isActiveAndEnabled)
            {
                worldVel = _flight.Velocity;
            }
            else
            {
                Vector3 raw = (transform.position - _lastPos) / dt;
                _estVelocity = Vector3.Lerp(_estVelocity, raw, 1f - Mathf.Exp(-12f * dt));
                worldVel = _estVelocity;
            }
            _lastPos = transform.position;
            float scale = Mathf.Max(1e-4f, transform.lossyScale.y);
            Vector3 lv = transform.InverseTransformDirection(worldVel) / scale;

            // Hover.
            float bob = Mathf.Sin(t * hoverFrequency * Mathf.PI * 2f) * hoverAmplitude
                        + (Mathf.PerlinNoise(t * 0.31f, 3.7f) - 0.5f) * hoverAmplitude * 0.8f;
            Vector3 bodyPos = new Vector3(
                (Mathf.PerlinNoise(t * 0.23f, 11.1f) - 0.5f) * 2f * hoverDrift,
                bob,
                (Mathf.PerlinNoise(7.3f, t * 0.19f) - 0.5f) * 2f * hoverDrift);

            // Lean into movement.
            float rollTarget = Mathf.Clamp(-lv.x * bankPerSpeed, -maxLean, maxLean);
            float pitchTarget = Mathf.Clamp(lv.z * leanPerSpeed, -maxLean, maxLean);
            float leanK = 1f - Mathf.Exp(-7f * dt);
            _roll = Mathf.Lerp(_roll, rollTarget, leanK);
            _pitch = Mathf.Lerp(_pitch, pitchTarget, leanK);

            // Look.
            float wantYaw = 0f, wantPitch = 0f;
            bool looking = false;
            if (_hasLookPoint && Time.time > _lookPointUntil) _hasLookPoint = false;
            Vector3 lookPos = Vector3.zero;
            if (_hasLookPoint)
            {
                lookPos = _lookPoint;
                looking = true;
            }
            else if (lookAtTarget)
            {
                Transform lt = lookTarget != null ? lookTarget : (_flight != null ? _flight.ResolvedTarget : null);
                if (lt == null)
                {
                    Camera cam = Camera.main;
                    if (cam != null) lt = cam.transform;
                }
                if (lt != null)
                {
                    lookPos = lt.position;
                    looking = true;
                }
            }

            if (looking)
            {
                Vector3 dir = transform.InverseTransformPoint(lookPos) - _rig.bodyPivot;
                if (dir.sqrMagnitude > 1e-6f)
                {
                    wantYaw = Mathf.Atan2(dir.x, dir.z) * Mathf.Rad2Deg;
                    wantPitch = -Mathf.Atan2(dir.y, new Vector2(dir.x, dir.z).magnitude) * Mathf.Rad2Deg;
                    if (Mathf.Abs(wantYaw) > 140f)
                    {
                        // Target is behind: do not strain, look ahead.
                        wantYaw = 0f;
                        wantPitch = 0f;
                    }
                }
            }
            if (Time.time < _glanceUntil)
            {
                wantYaw += _glance.x;
                wantPitch -= _glance.y;
            }

            float headYaw = Mathf.Clamp(wantYaw, -maxLookYaw, maxLookYaw);
            float headPitch = Mathf.Clamp(wantPitch, -maxLookPitch, maxLookPitch);
            float lookK = 1f - Mathf.Exp(-lookSpeed * dt);
            _lookYaw = Mathf.Lerp(_lookYaw, headYaw, lookK);
            _lookPitch = Mathf.Lerp(_lookPitch, headPitch, lookK);

            // Eyes lead the head: whatever the head has not turned yet, the eyes cover.
            GazeOffset = new Vector2(
                Mathf.Clamp((wantYaw - _lookYaw) / eyeRange, -1f, 1f),
                Mathf.Clamp(-(wantPitch - _lookPitch) / eyeRange, -1f, 1f));

            // Idle sway.
            Vector3 sway = new Vector3(
                (Mathf.PerlinNoise(t * 0.37f, 21.3f) - 0.5f),
                (Mathf.PerlinNoise(t * 0.29f, 47.9f) - 0.5f),
                (Mathf.PerlinNoise(t * 0.33f, 83.1f) - 0.5f)) * (2f * idleSway);

            // Talking.
            float energy = 0f;
            if (animateWhileTalking && _lipSync != null && _lipSync.isActiveAndEnabled) energy = _lipSync.Energy;
            _talk = Mathf.Lerp(_talk, energy, 1f - Mathf.Exp(-(energy > _talk ? 14f : 5f) * dt));
            float talk = _talk * talkIntensity;
            Vector3 talkEuler = new Vector3(
                -talk * 3.5f + Mathf.Sin(t * 6.1f) * talk * 1.6f,
                Mathf.Sin(t * 2.3f) * talk * 3f,
                Mathf.Sin(t * 3.1f + 1.3f) * talk * 2.2f);
            bodyPos.y += talk * 0.006f;

            // Arms: idle + drag + talking.
            float speed = lv.magnitude;
            float drag = Mathf.Clamp(-lv.z * armDrag, -40f, 40f);
            float lift = Mathf.Clamp(-lv.y * 22f, 0f, 45f) + Mathf.Clamp(speed * 5f, 0f, 18f);
            float side = Mathf.Clamp(lv.x * 10f, -20f, 20f);

            float lSwingT = Mathf.Sin(t * 0.9f) * armIdle + drag;
            float rSwingT = Mathf.Sin(t * 0.9f + 2.1f) * armIdle + drag;
            float lFlapT = armIdle * 0.6f + Mathf.Sin(t * 0.7f + 0.6f) * armIdle * 0.5f + lift + Mathf.Max(0f, side);
            float rFlapT = armIdle * 0.6f + Mathf.Sin(t * 0.7f + 3.4f) * armIdle * 0.5f + lift + Mathf.Max(0f, -side);

            float lTalk = Mathf.PerlinNoise(t * 1.7f, 5.5f);
            float rTalk = Mathf.PerlinNoise(9.1f, t * 1.5f);
            float lReachT = talk * 22f * lTalk;
            float rReachT = talk * 22f * rTalk;
            lSwingT += talk * (3f + 8f * lTalk);
            rSwingT += talk * (3f + 8f * rTalk);
            lFlapT += talk * (8f + 20f * lTalk);
            rFlapT += talk * (8f + 20f * rTalk);

            // Gesture.
            GesturePose g = default;
            if (_gesture != MascotGesture.None)
            {
                _gestureTime += dt;
                if (_gestureTime >= _gestureDuration)
                {
                    _gesture = MascotGesture.None;
                }
                else
                {
                    g = Evaluate(_gesture, _gestureTime, _gestureDuration);
                    if (_gestureMirror) g = Mirror(g);
                }
            }

            float w = g.weight;
            lSwingT = Mathf.Lerp(lSwingT, g.lSwing, w);
            rSwingT = Mathf.Lerp(rSwingT, g.rSwing, w);
            lFlapT = Mathf.Lerp(lFlapT, g.lFlap, w);
            rFlapT = Mathf.Lerp(rFlapT, g.rFlap, w);
            lReachT = Mathf.Lerp(lReachT, g.lReach, w);
            rReachT = Mathf.Lerp(rReachT, g.rReach, w);

            _lSwing.Step(lSwingT, armStiffness, armDamping, dt);
            _rSwing.Step(rSwingT, armStiffness, armDamping, dt);
            _lFlap.Step(lFlapT, armStiffness, armDamping, dt);
            _rFlap.Step(rFlapT, armStiffness, armDamping, dt);
            _lReach.Step(lReachT, armStiffness, armDamping, dt);
            _rReach.Step(rReachT, armStiffness, armDamping, dt);

            float lFlap = Mathf.Clamp(_lFlap.x, 0f, maxArmFlap);
            float rFlap = Mathf.Clamp(_rFlap.x, 0f, maxArmFlap);
            float lSwing = Mathf.Clamp(_lSwing.x, -60f, maxForwardSwing);
            float rSwing = Mathf.Clamp(_rSwing.x, -60f, maxForwardSwing);

            // Compose. While gesturing the head keeps a little of its look so it stays attentive.
            float lookKeep = 1f - 0.4f * w;
            Vector3 euler = new Vector3(
                _pitch + _lookPitch * lookKeep + sway.x + talkEuler.x + g.bodyEuler.x * w,
                _lookYaw * lookKeep + sway.y + talkEuler.y + g.bodyEuler.y * w + g.spin,
                _roll + sway.z + talkEuler.z + g.bodyEuler.z * w);
            bodyPos += g.bodyPos * w;

            Quaternion bodyRot = Quaternion.Euler(euler);
            // Swing forward is a negative turn around X; opening outward is around Z and reaching forward
            // is around Y, both mirrored per side.
            Quaternion leftRot = Quaternion.Euler(-lSwing, _lReach.x, -lFlap);
            Quaternion rightRot = Quaternion.Euler(-rSwing, -_rReach.x, rFlap);

            _rig.ApplyPose(bodyPos, bodyRot, leftRot, rightRot);
        }

        static GesturePose Mirror(GesturePose p)
        {
            return new GesturePose
            {
                lSwing = p.rSwing,
                lFlap = p.rFlap,
                lReach = p.rReach,
                rSwing = p.lSwing,
                rFlap = p.lFlap,
                rReach = p.lReach,
                bodyEuler = new Vector3(p.bodyEuler.x, -p.bodyEuler.y, -p.bodyEuler.z),
                bodyPos = new Vector3(-p.bodyPos.x, p.bodyPos.y, p.bodyPos.z),
                weight = p.weight,
                spin = -p.spin
            };
        }

        static GesturePose Evaluate(MascotGesture gesture, float t, float duration)
        {
            GesturePose p = default;
            float n = Mathf.Clamp01(t / duration);
            p.weight = Mathf.SmoothStep(0f, 1f, t / 0.28f) * Mathf.SmoothStep(0f, 1f, (duration - t) / 0.35f);
            const float tau = Mathf.PI * 2f;

            switch (gesture)
            {
                case MascotGesture.Wave:
                    p.rFlap = 68f + Mathf.Sin(t * 11f) * 20f;
                    p.rReach = 28f;
                    p.lFlap = 6f;
                    p.bodyEuler = new Vector3(-3f, 6f, -7f);
                    break;

                case MascotGesture.Nod:
                    p.bodyEuler = new Vector3(Mathf.Sin(n * tau * 2f) * 13f, 0f, 0f);
                    p.lFlap = p.rFlap = 6f;
                    break;

                case MascotGesture.Shake:
                    p.bodyEuler = new Vector3(0f, Mathf.Sin(n * tau * 2.5f) * 20f, 0f);
                    p.lFlap = p.rFlap = 10f;
                    break;

                case MascotGesture.Celebrate:
                    p.lFlap = 62f + Mathf.Sin(t * 13f) * 22f;
                    p.rFlap = 62f + Mathf.Sin(t * 13f + 1.4f) * 22f;
                    p.lReach = p.rReach = 15f;
                    p.bodyPos = new Vector3(0f, Mathf.Abs(Mathf.Sin(t * 5.2f)) * 0.07f, 0f);
                    p.bodyEuler = new Vector3(-6f, 0f, Mathf.Sin(t * 9f) * 8f);
                    break;

                case MascotGesture.Think:
                    p.rFlap = 36f;
                    p.rReach = 50f + Mathf.Sin(t * 2.2f) * 5f;
                    p.lFlap = 4f;
                    p.bodyEuler = new Vector3(-9f, -12f, 9f + Mathf.Sin(t * 1.6f) * 2f);
                    break;

                case MascotGesture.Present:
                    p.rFlap = 62f;
                    p.rReach = 30f + Mathf.Sin(t * 3f) * 5f;
                    p.lFlap = 6f;
                    p.bodyEuler = new Vector3(0f, 14f, -5f);
                    break;

                case MascotGesture.Point:
                    p.rFlap = 80f + Mathf.Sin(t * 7f) * 3f;
                    p.rReach = 64f;
                    p.lFlap = 4f;
                    p.bodyEuler = new Vector3(2f, 0f, -3f);
                    break;

                case MascotGesture.Spin:
                    p.lFlap = p.rFlap = 55f;
                    p.spin = 360f * Mathf.SmoothStep(0f, 1f, n);
                    p.bodyPos = new Vector3(0f, Mathf.Sin(n * Mathf.PI) * 0.05f, 0f);
                    break;

                case MascotGesture.Shrug:
                    p.lFlap = p.rFlap = 42f;
                    p.lReach = p.rReach = 12f;
                    p.bodyPos = new Vector3(0f, 0.018f, 0f);
                    p.bodyEuler = new Vector3(-4f, 0f, 6f);
                    break;
            }
            return p;
        }
    }
}

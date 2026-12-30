using System;
using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>One complete face shape. Expressions are presets of this.</summary>
    [Serializable]
    public struct FacePose
    {
        [Tooltip("Eye width multiplier.")] public float eyeWidth;
        [Tooltip("Eye height multiplier.")] public float eyeHeight;
        [Tooltip("0 = open, 1 = upper lid fully down.")] [Range(0f, 1f)] public float upperLid;
        [Tooltip("0 = open, 1 = lower lid fully up. Gives the smiling eye.")] [Range(0f, 1f)] public float lowerLid;
        [Tooltip("Positive = inner corners down (angry). Negative = outer corners down (sad).")] [Range(-1f, 1f)] public float slant;
        [Tooltip("Mouth curve. 1 = smile, -1 = frown.")] [Range(-1.5f, 1.5f)] public float smile;
        [Tooltip("Mouth width multiplier.")] public float mouthWidth;
        [Tooltip("How open the mouth rests, 0..1.")] [Range(0f, 1f)] public float mouthOpen;
        [Tooltip("Where the eyes rest, -1..1.")] public Vector2 gaze;
        [Tooltip("1 closes the bot's left eye.")] [Range(0f, 1f)] public float winkLeft;

        public static FacePose Lerp(FacePose a, FacePose b, float t)
        {
            return new FacePose
            {
                eyeWidth = Mathf.Lerp(a.eyeWidth, b.eyeWidth, t),
                eyeHeight = Mathf.Lerp(a.eyeHeight, b.eyeHeight, t),
                upperLid = Mathf.Lerp(a.upperLid, b.upperLid, t),
                lowerLid = Mathf.Lerp(a.lowerLid, b.lowerLid, t),
                slant = Mathf.Lerp(a.slant, b.slant, t),
                smile = Mathf.Lerp(a.smile, b.smile, t),
                mouthWidth = Mathf.Lerp(a.mouthWidth, b.mouthWidth, t),
                mouthOpen = Mathf.Lerp(a.mouthOpen, b.mouthOpen, t),
                gaze = Vector2.Lerp(a.gaze, b.gaze, t),
                winkLeft = Mathf.Lerp(a.winkLeft, b.winkLeft, t)
            };
        }

        public static FacePose Preset(MascotExpression e)
        {
            FacePose p = new FacePose { eyeWidth = 1f, eyeHeight = 1f, smile = 0.35f, mouthWidth = 1f };
            switch (e)
            {
                case MascotExpression.Happy:
                    p.lowerLid = 0.5f; p.smile = 1f; p.mouthWidth = 1.15f; p.eyeWidth = 1.05f;
                    break;
                case MascotExpression.Excited:
                    p.lowerLid = 0.42f; p.smile = 1.2f; p.mouthWidth = 1.2f; p.eyeWidth = 1.12f; p.eyeHeight = 1.1f; p.mouthOpen = 0.45f;
                    break;
                case MascotExpression.Sad:
                    p.upperLid = 0.22f; p.slant = -0.55f; p.smile = -0.9f; p.mouthWidth = 0.8f; p.eyeHeight = 0.9f; p.gaze = new Vector2(0f, -0.35f);
                    break;
                case MascotExpression.Angry:
                    p.upperLid = 0.2f; p.slant = 0.75f; p.smile = -0.6f; p.mouthWidth = 0.8f; p.eyeHeight = 0.88f;
                    break;
                case MascotExpression.Surprised:
                    p.eyeWidth = 1.1f; p.eyeHeight = 1.22f; p.smile = 0f; p.mouthWidth = 0.5f; p.mouthOpen = 0.7f;
                    break;
                case MascotExpression.Sleepy:
                    p.upperLid = 0.62f; p.smile = 0.1f; p.mouthWidth = 0.75f;
                    break;
                case MascotExpression.Thinking:
                    p.upperLid = 0.18f; p.eyeHeight = 0.92f; p.smile = 0f; p.mouthWidth = 0.55f; p.gaze = new Vector2(0.55f, 0.6f);
                    break;
                case MascotExpression.Wink:
                    p.winkLeft = 1f; p.smile = 1f; p.mouthWidth = 1.1f; p.lowerLid = 0.2f;
                    break;
            }
            return p;
        }
    }

    /// <summary>
    /// Draws and animates the face on the screen visor: eyes that blink, dart and follow the player,
    /// expressions, and a mouth driven by <see cref="MascotLipSync"/>.
    /// </summary>
    [ExecuteAlways]
    [DisallowMultipleComponent]
    [DefaultExecutionOrder(60)]
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Face")]
    public class MascotFace : MonoBehaviour
    {
        [Tooltip("The face screen renderer. Its material should use the MascotBot/Face shader.")]
        public Renderer faceRenderer;

        [Header("Look")]
        public Color screenColor = new Color(0.012f, 0.014f, 0.022f, 1f);
        [ColorUsage(false, true)] public Color eyeColor = new Color(1f, 0.52f, 0.08f, 1f);
        [ColorUsage(false, true)] public Color mouthColor = new Color(1f, 0.52f, 0.08f, 1f);
        [Range(0f, 4f)] public float brightness = 1.4f;
        [Range(0f, 2f)] public float glow = 0.7f;
        [Range(0f, 1f)] public float scanlines = 0.3f;
        public MouthStyle mouthStyle = MouthStyle.Shape;

        [Header("Layout (screen height runs -1 to 1)")]
        [Tooltip("Distance of each eye from the centre.")]
        public float eyeSpacing = 0.62f;
        public float eyeHeight = 0.16f;
        public Vector2 eyeSize = new Vector2(0.2f, 0.33f);
        [Range(0f, 1f)] public float eyeRoundness = 0.8f;
        public Vector2 mouthPosition = new Vector2(0f, -0.5f);
        public float mouthWidth = 0.26f;
        [Tooltip("Mouth height when fully open.")]
        public float mouthOpenHeight = 0.2f;
        public float lineThickness = 0.03f;
        [Tooltip("How far the eyes travel on screen when looking around.")]
        public Vector2 gazeTravel = new Vector2(0.16f, 0.1f);

        [Header("Life")]
        public bool autoBlink = true;
        [Tooltip("Shortest and longest wait between blinks, in seconds.")]
        public Vector2 blinkInterval = new Vector2(2.2f, 6f);
        [Min(0.02f)] public float blinkDuration = 0.14f;
        [Tooltip("Small quick eye movements, like a living eye makes.")]
        public bool eyeDarts = true;
        [Min(0.1f)] public float expressionSpeed = 9f;

        [Header("Expression")]
        public MascotExpression defaultExpression = MascotExpression.Neutral;

        /// <summary>The expression currently shown (or being blended towards).</summary>
        public MascotExpression Expression => _expression;

        static readonly int IdFaceRect = Shader.PropertyToID("_FaceRect");
        static readonly int IdEyeL = Shader.PropertyToID("_EyeL");
        static readonly int IdEyeR = Shader.PropertyToID("_EyeR");
        static readonly int IdLidL = Shader.PropertyToID("_LidL");
        static readonly int IdLidR = Shader.PropertyToID("_LidR");
        static readonly int IdMouth = Shader.PropertyToID("_Mouth");
        static readonly int IdMouthFx = Shader.PropertyToID("_MouthFx");
        static readonly int IdScreenColor = Shader.PropertyToID("_ScreenColor");
        static readonly int IdEyeColor = Shader.PropertyToID("_EyeColor");
        static readonly int IdMouthColor = Shader.PropertyToID("_MouthColor");
        static readonly int IdBrightness = Shader.PropertyToID("_Brightness");
        static readonly int IdGlow = Shader.PropertyToID("_Glow");
        static readonly int IdScanlines = Shader.PropertyToID("_Scanlines");

        MaterialPropertyBlock _block;
        MascotMotion _motion;
        MascotLipSync _lipSync;

        MascotExpression _expression;
        FacePose _pose, _targetPose;
        float _revertAt = -1f;

        float _blink;          // 0 open .. 1 closed
        float _blinkTimer = -1f;
        float _nextBlink;
        int _blinksQueued;
        bool _repeatBlink;

        Vector2 _dart, _dartTarget;
        float _nextDart;
        Vector2 _gaze;

        void OnEnable()
        {
            _motion = GetComponentInParent<MascotMotion>();
            _lipSync = GetComponentInParent<MascotLipSync>();
            if (faceRenderer == null)
            {
                MascotRig rig = GetComponentInParent<MascotRig>();
                if (rig != null) faceRenderer = rig.faceRenderer;
            }
            _expression = defaultExpression;
            _targetPose = _pose = FacePose.Preset(_expression);
            _blink = 0f;
            _blinkTimer = -1f;
            ScheduleBlink();
            Apply();
        }

        void OnValidate()
        {
            if (!Application.isPlaying && isActiveAndEnabled)
            {
                _expression = defaultExpression;
                _targetPose = _pose = FacePose.Preset(_expression);
                Apply();
            }
        }

        /// <summary>Shows an expression. With holdSeconds above zero it returns to the default afterwards.</summary>
        public void SetExpression(MascotExpression expression, float holdSeconds = 0f)
        {
            _expression = expression;
            _targetPose = FacePose.Preset(expression);
            _revertAt = holdSeconds > 0f ? Time.time + holdSeconds : -1f;
            if (!Application.isPlaying)
            {
                _pose = _targetPose;
                Apply();
            }
        }

        /// <summary>Shows a face you built yourself instead of a preset.</summary>
        public void SetCustomPose(FacePose pose, float holdSeconds = 0f)
        {
            _targetPose = pose;
            _revertAt = holdSeconds > 0f ? Time.time + holdSeconds : -1f;
        }

        /// <summary>Back to the default expression.</summary>
        public void ResetExpression()
        {
            SetExpression(defaultExpression);
        }

        /// <summary>Blink now.</summary>
        public void Blink(int times = 1)
        {
            _blinksQueued = Mathf.Max(0, times - 1);
            _blinkTimer = 0f;
        }

        void ScheduleBlink()
        {
            _nextBlink = Time.time + UnityEngine.Random.Range(blinkInterval.x, Mathf.Max(blinkInterval.x, blinkInterval.y));
        }

        void LateUpdate()
        {
            if (!Application.isPlaying)
            {
                Apply();
                return;
            }

            float dt = Time.deltaTime;

            if (_revertAt > 0f && Time.time >= _revertAt)
            {
                _revertAt = -1f;
                SetExpression(defaultExpression);
            }

            _pose = FacePose.Lerp(_pose, _targetPose, 1f - Mathf.Exp(-expressionSpeed * dt));

            // Blink.
            if (_blinkTimer < 0f && (autoBlink || _repeatBlink) && Time.time >= _nextBlink)
            {
                _blinkTimer = 0f;
                if (_repeatBlink) _repeatBlink = false;
                else _blinksQueued = UnityEngine.Random.value < 0.18f ? 1 : 0;
            }
            if (_blinkTimer >= 0f)
            {
                _blinkTimer += dt;
                float n = _blinkTimer / blinkDuration;
                // Close fast, open a little slower.
                _blink = n < 0.4f ? Mathf.SmoothStep(0f, 1f, n / 0.4f) : Mathf.SmoothStep(1f, 0f, (n - 0.4f) / 0.6f);
                if (n >= 1f)
                {
                    _blink = 0f;
                    if (_blinksQueued > 0)
                    {
                        _blinksQueued--;
                        // Short pause, then blink again.
                        _blinkTimer = -1f;
                        _repeatBlink = true;
                        _nextBlink = Time.time + 0.07f;
                    }
                    else
                    {
                        _blinkTimer = -1f;
                        ScheduleBlink();
                    }
                }
            }

            // Eye darts.
            if (eyeDarts)
            {
                if (Time.time >= _nextDart)
                {
                    _dartTarget = new Vector2(UnityEngine.Random.Range(-0.22f, 0.22f), UnityEngine.Random.Range(-0.14f, 0.14f));
                    if (UnityEngine.Random.value < 0.45f) _dartTarget = Vector2.zero;
                    _nextDart = Time.time + UnityEngine.Random.Range(0.5f, 2.4f);
                }
                _dart = Vector2.Lerp(_dart, _dartTarget, 1f - Mathf.Exp(-28f * dt));
            }
            else
            {
                _dart = Vector2.zero;
            }

            Vector2 wantGaze = _pose.gaze + _dart;
            if (_motion != null && _motion.isActiveAndEnabled) wantGaze += _motion.GazeOffset;
            wantGaze = Vector2.ClampMagnitude(wantGaze, 1f);
            _gaze = Vector2.Lerp(_gaze, wantGaze, 1f - Mathf.Exp(-20f * dt));

            Apply();
        }

        /// <summary>Pushes the current face to the renderer. Called automatically every frame.</summary>
        public void Apply()
        {
            if (faceRenderer == null) return;
            if (_block == null) _block = new MaterialPropertyBlock();
            if (_pose.eyeWidth <= 0f) _pose = _targetPose = FacePose.Preset(defaultExpression);

            Bounds b = LocalBounds();
            float inv = 1f / Mathf.Max(1e-5f, b.extents.y);

            Vector2 gazeShift = Vector2.Scale(_gaze, gazeTravel);
            Vector2 half = new Vector2(eyeSize.x * _pose.eyeWidth, eyeSize.y * _pose.eyeHeight);

            float blinkL = Mathf.Max(_blink, _pose.winkLeft);
            float blinkR = _blink;
            float closed = lineThickness * 0.9f;

            Vector4 eyeL = new Vector4(-eyeSpacing + gazeShift.x, eyeHeight + gazeShift.y, half.x, Mathf.Lerp(half.y, closed, blinkL));
            Vector4 eyeR = new Vector4(eyeSpacing + gazeShift.x, eyeHeight + gazeShift.y, half.x, Mathf.Lerp(half.y, closed, blinkR));
            Vector4 lidL = new Vector4(_pose.upperLid * (1f - blinkL), _pose.lowerLid * (1f - blinkL), _pose.slant * (1f - blinkL), eyeRoundness);
            Vector4 lidR = new Vector4(_pose.upperLid * (1f - blinkR), _pose.lowerLid * (1f - blinkR), _pose.slant * (1f - blinkR), eyeRoundness);

            float open = _pose.mouthOpen;
            float width = 0.5f;
            if (_lipSync != null && _lipSync.isActiveAndEnabled && Application.isPlaying)
            {
                float talk = _lipSync.Open;
                if (_lipSync.IsActive)
                {
                    open = Mathf.Lerp(open * 0.35f, 1f, talk);
                    width = _lipSync.Width;
                }
            }

            float hw = mouthWidth * _pose.mouthWidth * Mathf.Lerp(0.55f, 1.45f, width);
            float hh = Mathf.Max(lineThickness, open * mouthOpenHeight);
            if (mouthStyle == MouthStyle.Bars)
            {
                hw = mouthWidth * 1.35f;
                hh = Mathf.Max(lineThickness, open * mouthOpenHeight * 1.5f);
            }
            float smile = _pose.smile * Mathf.Lerp(1f, 0.45f, Mathf.Clamp01(open));
            Vector2 mouthShift = gazeShift * 0.45f;

            faceRenderer.GetPropertyBlock(_block);
            _block.SetVector(IdFaceRect, new Vector4(b.center.x, b.center.y, 0f, inv));
            _block.SetVector(IdEyeL, eyeL);
            _block.SetVector(IdEyeR, eyeR);
            _block.SetVector(IdLidL, lidL);
            _block.SetVector(IdLidR, lidR);
            _block.SetVector(IdMouth, new Vector4(mouthPosition.x + mouthShift.x, mouthPosition.y + mouthShift.y, hw, hh));
            _block.SetVector(IdMouthFx, new Vector4(smile, lineThickness, (float)mouthStyle, 0f));
            _block.SetColor(IdScreenColor, screenColor);
            _block.SetColor(IdEyeColor, eyeColor);
            _block.SetColor(IdMouthColor, mouthColor);
            _block.SetFloat(IdBrightness, brightness);
            _block.SetFloat(IdGlow, glow);
            _block.SetFloat(IdScanlines, scanlines);
            faceRenderer.SetPropertyBlock(_block);
        }

        Bounds LocalBounds()
        {
            MeshFilter mf = faceRenderer.GetComponent<MeshFilter>();
            if (mf != null && mf.sharedMesh != null) return mf.sharedMesh.bounds;
            SkinnedMeshRenderer smr = faceRenderer as SkinnedMeshRenderer;
            if (smr != null) return smr.localBounds;
            return new Bounds(Vector3.zero, Vector3.one * 0.2f);
        }
    }
}

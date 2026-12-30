using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>
    /// Adds a flame to each exhaust nozzle. Flames grow when the bot accelerates or climbs
    /// and settle to a gentle flicker while it hovers.
    /// </summary>
    [DisallowMultipleComponent]
    [DefaultExecutionOrder(70)]
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Thruster")]
    public class MascotThruster : MonoBehaviour
    {
        [Tooltip("One transform per nozzle. The flame shoots along its forward (blue) axis.")]
        public Transform[] nozzles = new Transform[0];

        [Tooltip("Material using the MascotBot/Glow shader.")]
        public Material flameMaterial;

        [Min(0.001f)] public float flameLength = 0.11f;
        [Min(0.001f)] public float flameRadius = 0.026f;
        [Tooltip("Flame size while hovering, as a fraction of full thrust.")]
        [Range(0f, 1f)] public float idleThrust = 0.55f;
        [Range(0f, 1f)] public float flicker = 0.25f;

        [Tooltip("Optional light that pulses with the flames.")]
        public Light glowLight;
        public float lightIntensity = 0.6f;

        /// <summary>Current thrust, 0..1.5.</summary>
        public float Thrust { get; private set; }

        MascotFlight _flight;
        Transform[] _flames;
        Mesh _mesh;
        float _seed;

        void Awake()
        {
            _flight = GetComponentInParent<MascotFlight>();
            _seed = Random.value * 50f;
        }

        void OnEnable()
        {
            Build();
        }

        void OnDisable()
        {
            if (_flames != null)
            {
                foreach (Transform f in _flames) if (f != null) Destroy(f.gameObject);
            }
            _flames = null;
            if (_mesh != null) Destroy(_mesh);
            _mesh = null;
        }

        void Build()
        {
            if (nozzles == null || nozzles.Length == 0 || flameMaterial == null) return;
            _mesh = BuildCone(14);
            _flames = new Transform[nozzles.Length];
            for (int i = 0; i < nozzles.Length; i++)
            {
                if (nozzles[i] == null) continue;
                GameObject go = new GameObject("Flame");
                go.hideFlags = HideFlags.DontSave;
                go.layer = nozzles[i].gameObject.layer;
                go.transform.SetParent(nozzles[i], false);
                go.AddComponent<MeshFilter>().sharedMesh = _mesh;
                MeshRenderer mr = go.AddComponent<MeshRenderer>();
                mr.sharedMaterial = flameMaterial;
                mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                mr.receiveShadows = false;
                _flames[i] = go.transform;
            }
        }

        void LateUpdate()
        {
            if (_flames == null) return;
            float dt = Time.deltaTime;

            float want = idleThrust;
            if (_flight != null && _flight.isActiveAndEnabled)
            {
                Vector3 a = _flight.Acceleration;
                Vector3 v = _flight.Velocity;
                want += Mathf.Clamp01(a.magnitude / 6f) * 0.6f + Mathf.Clamp01(v.magnitude / 3f) * 0.3f + Mathf.Clamp(v.y * 0.4f, -0.25f, 0.4f);
            }
            Thrust = Mathf.Lerp(Thrust, Mathf.Clamp(want, 0.15f, 1.5f), 1f - Mathf.Exp(-8f * dt));

            float t = Time.time * 23f + _seed;
            for (int i = 0; i < _flames.Length; i++)
            {
                if (_flames[i] == null) continue;
                float n = 1f + (Mathf.PerlinNoise(t, i * 7.7f) - 0.5f) * 2f * flicker;
                float len = flameLength * Thrust * n;
                float rad = flameRadius * Mathf.Lerp(0.8f, 1.1f, Thrust) * (2f - n) * 0.5f * 2f;
                _flames[i].localScale = new Vector3(rad, rad, len);
            }

            if (glowLight != null)
            {
                glowLight.intensity = lightIntensity * Thrust * (1f + (Mathf.PerlinNoise(t, 99f) - 0.5f) * flicker);
            }
        }

        // Unit cone along +Z: radius 1 at z = 0, tip at z = 1. UV.y runs base to tip.
        static Mesh BuildCone(int segments)
        {
            const int rings = 4;
            Vector3[] verts = new Vector3[(segments + 1) * (rings + 1)];
            Vector3[] normals = new Vector3[verts.Length];
            Vector2[] uvs = new Vector2[verts.Length];
            int[] tris = new int[segments * rings * 6];

            for (int r = 0; r <= rings; r++)
            {
                float v = r / (float)rings;
                // Slight bulge near the base, tapering to a point.
                float radius = Mathf.Sin((1f - v) * Mathf.PI * 0.5f) * Mathf.Lerp(1f, 0.85f, v) * (1f - v * v * 0.15f);
                if (r == rings) radius = 0f;
                for (int s = 0; s <= segments; s++)
                {
                    float a = s / (float)segments * Mathf.PI * 2f;
                    Vector3 dir = new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0f);
                    int idx = r * (segments + 1) + s;
                    verts[idx] = dir * radius + Vector3.forward * v;
                    normals[idx] = (dir + Vector3.forward * 0.3f).normalized;
                    uvs[idx] = new Vector2(s / (float)segments, v);
                }
            }

            int ti = 0;
            for (int r = 0; r < rings; r++)
            {
                for (int s = 0; s < segments; s++)
                {
                    int a = r * (segments + 1) + s;
                    int b = a + segments + 1;
                    tris[ti++] = a; tris[ti++] = b; tris[ti++] = a + 1;
                    tris[ti++] = a + 1; tris[ti++] = b; tris[ti++] = b + 1;
                }
            }

            Mesh m = new Mesh { name = "MascotFlame", hideFlags = HideFlags.DontSave };
            m.vertices = verts;
            m.normals = normals;
            m.uv = uvs;
            m.triangles = tris;
            m.RecalculateBounds();
            return m;
        }
    }
}

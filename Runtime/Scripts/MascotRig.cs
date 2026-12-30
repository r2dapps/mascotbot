using System.Collections.Generic;
using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>
    /// Describes which transforms of the model are the body, the arms and the face.
    /// The model needs no bones: parts are posed every frame around pivots defined here.
    /// All pivots are in this transform's local space.
    /// </summary>
    [DisallowMultipleComponent]
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Rig")]
    public class MascotRig : MonoBehaviour
    {
        [Tooltip("Everything that moves with the body: head, face, back, exhaust, thruster nozzles, voice source.")]
        public List<Transform> bodyParts = new List<Transform>();

        [Tooltip("The bot's left arm or hand (on its own left side, local -X).")]
        public Transform leftArm;

        [Tooltip("The bot's right arm or hand (local +X).")]
        public Transform rightArm;

        [Tooltip("Renderer of the face screen. The face shader draws eyes and mouth on it.")]
        public Renderer faceRenderer;

        [Tooltip("Point the body tilts and turns around.")]
        public Vector3 bodyPivot = Vector3.zero;

        [Tooltip("Point the left arm swings around.")]
        public Vector3 leftShoulder = new Vector3(-0.115f, 0f, 0f);

        [Tooltip("Point the right arm swings around.")]
        public Vector3 rightShoulder = new Vector3(0.115f, 0f, 0f);

        struct Rest
        {
            public Transform t;
            public Vector3 pos;
            public Quaternion rot;
        }

        readonly List<Rest> _body = new List<Rest>();
        Rest _left, _right;
        bool _captured;

        public bool IsCaptured => _captured;

        void Awake()
        {
            Capture();
        }

        /// <summary>Stores the current pose of every part as its rest pose.</summary>
        public void Capture()
        {
            _body.Clear();
            for (int i = 0; i < bodyParts.Count; i++)
            {
                if (bodyParts[i] != null) _body.Add(MakeRest(bodyParts[i]));
            }
            _left = leftArm != null ? MakeRest(leftArm) : default;
            _right = rightArm != null ? MakeRest(rightArm) : default;
            _captured = true;
        }

        /// <summary>Puts every part back in its rest pose.</summary>
        public void ResetPose()
        {
            if (!_captured) return;
            ApplyPose(Vector3.zero, Quaternion.identity, Quaternion.identity, Quaternion.identity);
        }

        Rest MakeRest(Transform t)
        {
            return new Rest
            {
                t = t,
                pos = transform.InverseTransformPoint(t.position),
                rot = Quaternion.Inverse(transform.rotation) * t.rotation
            };
        }

        /// <summary>
        /// Poses the whole bot. The body moves by <paramref name="bodyOffset"/> and turns by
        /// <paramref name="bodyRotation"/> around the body pivot; each arm additionally turns around its shoulder.
        /// </summary>
        public void ApplyPose(Vector3 bodyOffset, Quaternion bodyRotation, Quaternion leftArmRotation, Quaternion rightArmRotation)
        {
            if (!_captured) Capture();
            Quaternion rootRot = transform.rotation;

            for (int i = 0; i < _body.Count; i++)
            {
                Rest r = _body[i];
                if (r.t == null) continue;
                Vector3 p = bodyPivot + bodyRotation * (r.pos - bodyPivot) + bodyOffset;
                r.t.SetPositionAndRotation(transform.TransformPoint(p), rootRot * bodyRotation * r.rot);
            }

            ApplyArm(_left, leftShoulder, leftArmRotation, bodyOffset, bodyRotation, rootRot);
            ApplyArm(_right, rightShoulder, rightArmRotation, bodyOffset, bodyRotation, rootRot);
        }

        void ApplyArm(Rest r, Vector3 shoulder, Quaternion armRot, Vector3 bodyOffset, Quaternion bodyRot, Quaternion rootRot)
        {
            if (r.t == null) return;
            Vector3 p = shoulder + armRot * (r.pos - shoulder);
            p = bodyPivot + bodyRot * (p - bodyPivot) + bodyOffset;
            r.t.SetPositionAndRotation(transform.TransformPoint(p), rootRot * bodyRot * armRot * r.rot);
        }

        /// <summary>
        /// Fills the part lists by looking at object names under this transform
        /// ("face", "left"/"right" + "hand"/"arm"; everything else with a renderer is body).
        /// </summary>
        public void AutoBind()
        {
            bodyParts.Clear();
            leftArm = rightArm = null;
            faceRenderer = null;

            Renderer[] renderers = GetComponentsInChildren<Renderer>(true);
            Bounds body = new Bounds();
            bool hasBody = false;

            foreach (Renderer r in renderers)
            {
                if (!(r is MeshRenderer) && !(r is SkinnedMeshRenderer)) continue;
                string n = r.name.ToLowerInvariant();
                bool arm = n.Contains("hand") || n.Contains("arm");
                if (arm && n.Contains("left") && leftArm == null) { leftArm = r.transform; continue; }
                if (arm && n.Contains("right") && rightArm == null) { rightArm = r.transform; continue; }

                if (n.Contains("face") && faceRenderer == null) faceRenderer = r;
                bodyParts.Add(r.transform);

                Bounds b = LocalBounds(r);
                if (!hasBody) { body = b; hasBody = true; } else body.Encapsulate(b);
            }

            if (hasBody) bodyPivot = body.center;
            if (leftArm != null) leftShoulder = GuessShoulder(leftArm);
            if (rightArm != null) rightShoulder = GuessShoulder(rightArm);
        }

        Vector3 GuessShoulder(Transform arm)
        {
            Renderer r = arm.GetComponent<Renderer>();
            if (r == null) return transform.InverseTransformPoint(arm.position);
            Bounds b = LocalBounds(r);
            return b.center + new Vector3(0f, b.extents.y * 0.45f, 0f);
        }

        Bounds LocalBounds(Renderer r)
        {
            Bounds wb = r.bounds;
            Vector3 c = transform.InverseTransformPoint(wb.center);
            Vector3 s = transform.lossyScale;
            Vector3 e = new Vector3(
                wb.extents.x / Mathf.Max(1e-5f, Mathf.Abs(s.x)),
                wb.extents.y / Mathf.Max(1e-5f, Mathf.Abs(s.y)),
                wb.extents.z / Mathf.Max(1e-5f, Mathf.Abs(s.z)));
            return new Bounds(c, e * 2f);
        }

        /// <summary>Adds a transform to the body group so it follows body motion (for attachments).</summary>
        public void AddBodyPart(Transform t)
        {
            if (t == null || bodyParts.Contains(t)) return;
            bodyParts.Add(t);
            if (_captured) _body.Add(MakeRest(t));
        }

        void OnDrawGizmosSelected()
        {
            Gizmos.matrix = transform.localToWorldMatrix;
            Gizmos.color = Color.yellow;
            Gizmos.DrawWireSphere(bodyPivot, 0.012f);
            Gizmos.color = Color.cyan;
            Gizmos.DrawWireSphere(leftShoulder, 0.012f);
            Gizmos.DrawWireSphere(rightShoulder, 0.012f);
        }
    }
}

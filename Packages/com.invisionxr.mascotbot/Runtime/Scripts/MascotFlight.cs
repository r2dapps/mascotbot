using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Events;

namespace InvisionXR.Mascot
{
    /// <summary>
    /// Moves the bot through the world: follows the player, flies to points, or hovers in place.
    /// Only the root transform is moved here; tilting, bobbing and arms are handled by <see cref="MascotMotion"/>.
    /// </summary>
    [DisallowMultipleComponent]
    [DefaultExecutionOrder(-50)]
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Flight")]
    public class MascotFlight : MonoBehaviour
    {
        [Header("Mode")]
        public FlightMode mode = FlightMode.Follow;

        [Tooltip("Who to follow. Leave empty to use the main camera (the player's head in VR).")]
        public Transform target;

        [Tooltip("Use Camera.main when no target is assigned.")]
        public bool useMainCameraAsTarget = true;

        [Header("Follow")]
        [Tooltip("Where to hover relative to the target: X = right, Y = up, Z = in front. Uses the target's heading only, so looking up or down does not drag the bot around.")]
        public Vector3 followOffset = new Vector3(0.45f, -0.12f, 1.0f);

        [Tooltip("The bot stays put until the target has moved or turned this far (metres). Stops it from jittering with every head movement.")]
        [Min(0f)] public float lazyRadius = 0.35f;

        [Tooltip("Never get closer to the target than this.")]
        [Min(0f)] public float minDistance = 0.45f;

        [Header("Movement")]
        [Tooltip("Lower is snappier, higher is floatier.")]
        [Min(0.01f)] public float smoothTime = 0.55f;
        [Min(0.1f)] public float maxSpeed = 3.5f;
        [Tooltip("How quickly the bot turns to face where it is looking.")]
        [Min(0.1f)] public float turnSpeed = 4f;
        [Tooltip("Turn towards the target when hovering. When off, the bot keeps its heading.")]
        public bool faceTarget = true;
        [Tooltip("Face the direction of travel while flying to a point.")]
        public bool faceTravelDirection = true;
        [Min(0.01f)] public float arriveDistance = 0.08f;

        [Header("Obstacles")]
        [Tooltip("Keep the follow spot out of walls by pulling the bot closer to the target.")]
        public bool avoidObstacles = true;
        public LayerMask obstacleMask = ~0;
        [Min(0.01f)] public float bodyRadius = 0.25f;

        [Header("Events")]
        public UnityEvent onArrived = new UnityEvent();

        /// <summary>World-space velocity in metres per second.</summary>
        public Vector3 Velocity => _velocity;

        /// <summary>Smoothed world-space acceleration.</summary>
        public Vector3 Acceleration => _acceleration;

        /// <summary>True while flying to a point and not there yet.</summary>
        public bool IsTravelling => mode == FlightMode.MoveTo && !_arrived;

        /// <summary>The transform the bot treats as "the player", after resolving the main camera.</summary>
        public Transform ResolvedTarget
        {
            get
            {
                if (target != null) return target;
                if (!useMainCameraAsTarget) return null;
                if (_cachedCamera == null || !_cachedCamera.isActiveAndEnabled)
                {
                    Camera cam = Camera.main;
                    _cachedCamera = cam;
                }
                return _cachedCamera != null ? _cachedCamera.transform : null;
            }
        }

        Vector3 _velocity, _acceleration, _lastVelocity;
        Vector3 _goal;
        Vector3 _movePoint;
        Transform _moveTransform;
        readonly Queue<Vector3> _path = new Queue<Vector3>();
        bool _chasing = true;
        bool _arrived;
        bool _hasGoal;
        Vector3 _lastHeading = Vector3.forward;
        Camera _cachedCamera;

        void OnEnable()
        {
            _goal = transform.position;
            _hasGoal = false;
            _chasing = true;
            _velocity = _acceleration = _lastVelocity = Vector3.zero;
        }

        /// <summary>Follow a target. Pass nothing to follow the main camera.</summary>
        public void Follow(Transform newTarget = null)
        {
            if (newTarget != null) target = newTarget;
            _path.Clear();
            mode = FlightMode.Follow;
            _chasing = true;
        }

        /// <summary>Hover at the current position.</summary>
        public void Stay()
        {
            _path.Clear();
            mode = FlightMode.Stay;
            _goal = transform.position;
        }

        /// <summary>Fly to a world position and hover there.</summary>
        public void FlyTo(Vector3 worldPosition)
        {
            _path.Clear();
            _moveTransform = null;
            _movePoint = worldPosition;
            _arrived = false;
            mode = FlightMode.MoveTo;
        }

        /// <summary>Fly to a transform and keep tracking it if it moves.</summary>
        public void FlyTo(Transform destination)
        {
            if (destination == null) return;
            _path.Clear();
            _moveTransform = destination;
            _arrived = false;
            mode = FlightMode.MoveTo;
        }

        /// <summary>Fly through a list of points in order. <see cref="onArrived"/> fires at the last one.</summary>
        public void FlyAlong(IEnumerable<Vector3> points)
        {
            _path.Clear();
            if (points != null)
            {
                foreach (Vector3 p in points) _path.Enqueue(p);
            }
            if (_path.Count == 0) return;
            _moveTransform = null;
            _movePoint = _path.Dequeue();
            _arrived = false;
            mode = FlightMode.MoveTo;
        }

        /// <summary>Jump to a position instantly, with no flight.</summary>
        public void Teleport(Vector3 worldPosition)
        {
            transform.position = worldPosition;
            _goal = worldPosition;
            _velocity = _acceleration = _lastVelocity = Vector3.zero;
        }

        /// <summary>Jump straight to the follow spot next to the target.</summary>
        public void SnapToFollowPoint()
        {
            Transform t = ResolvedTarget;
            if (t == null) return;
            Teleport(FollowPoint(t));
            Vector3 look = t.position - transform.position;
            look.y = 0f;
            if (look.sqrMagnitude > 1e-4f) transform.rotation = Quaternion.LookRotation(look);
        }

        void Update()
        {
            float dt = Time.deltaTime;
            if (dt <= 0f) return;

            Transform t = ResolvedTarget;
            if (!_hasGoal)
            {
                _goal = transform.position;
                _hasGoal = true;
            }

            switch (mode)
            {
                case FlightMode.Follow:
                    if (t != null)
                    {
                        Vector3 candidate = FollowPoint(t);
                        if (!_chasing && (candidate - _goal).magnitude > lazyRadius) _chasing = true;
                        if (_chasing)
                        {
                            _goal = candidate;
                            if ((transform.position - _goal).sqrMagnitude < 0.05f * 0.05f) _chasing = false;
                        }
                    }
                    break;

                case FlightMode.MoveTo:
                    if (_moveTransform != null) _movePoint = _moveTransform.position;
                    _goal = _movePoint;
                    if (!_arrived && (transform.position - _goal).magnitude <= arriveDistance)
                    {
                        if (_path.Count > 0)
                        {
                            _movePoint = _path.Dequeue();
                        }
                        else
                        {
                            _arrived = true;
                            onArrived.Invoke();
                        }
                    }
                    break;
            }

            Vector3 pos = Vector3.SmoothDamp(transform.position, _goal, ref _velocity, smoothTime, maxSpeed, dt);
            transform.position = pos;

            Vector3 rawAccel = (_velocity - _lastVelocity) / dt;
            _acceleration = Vector3.Lerp(_acceleration, rawAccel, 1f - Mathf.Exp(-10f * dt));
            _lastVelocity = _velocity;

            UpdateHeading(t, dt);
        }

        void UpdateHeading(Transform t, float dt)
        {
            Vector3 face = Vector3.zero;
            Vector3 planar = new Vector3(_velocity.x, 0f, _velocity.z);

            if (mode == FlightMode.MoveTo && faceTravelDirection && planar.magnitude > 0.5f)
            {
                face = planar;
            }
            else if (faceTarget && t != null)
            {
                face = t.position - transform.position;
                face.y = 0f;
            }

            if (face.sqrMagnitude < 1e-4f) return;
            Quaternion want = Quaternion.LookRotation(face.normalized, Vector3.up);
            transform.rotation = Quaternion.Slerp(transform.rotation, want, 1f - Mathf.Exp(-turnSpeed * dt));
        }

        Vector3 FollowPoint(Transform t)
        {
            Vector3 fwd = t.forward;
            fwd.y = 0f;
            if (fwd.sqrMagnitude < 0.01f) fwd = _lastHeading; else fwd.Normalize();
            _lastHeading = fwd;
            Vector3 right = Vector3.Cross(Vector3.up, fwd);

            Vector3 origin = t.position;
            Vector3 point = origin + right * followOffset.x + Vector3.up * followOffset.y + fwd * followOffset.z;

            Vector3 dir = point - origin;
            float dist = dir.magnitude;
            if (dist < 1e-4f) return point;
            dir /= dist;

            if (avoidObstacles &&
                Physics.SphereCast(origin, bodyRadius, dir, out RaycastHit hit, dist, obstacleMask, QueryTriggerInteraction.Ignore) &&
                !hit.transform.IsChildOf(transform) && !hit.transform.IsChildOf(t.root))
            {
                dist = hit.distance;
            }

            return origin + dir * Mathf.Max(minDistance, dist);
        }
    }
}

using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace InvisionXR.Mascot.EditorTools
{
    /// <summary>
    /// Menu commands that build a ready-to-use Mascot Bot: model, materials for the active render pipeline,
    /// and every component wired up.
    /// </summary>
    public static class MascotBotCreator
    {
        // The shipped assets are found by their GUIDs, so this works whether the files were installed
        // as a package (Packages/...) or imported into Assets from a .unitypackage, and after being moved.
        const string ModelGuid = "fb8e37232e0ea214e86cd27394e6ff54";
        const string HeadTexGuid = "cf08fc8bba87b3e4f9a8070ae25efcf0";
        const string HandsTexGuid = "c5eff36f99718274db2e9f20abb03248";
        const string BackTexGuid = "75f97fa193f8caa49af17f99279652ec";

        /// <summary>Where the shipped model currently lives in the project, or null if it is missing.</summary>
        public static string ModelPath => Locate(ModelGuid, "SM_Mascot_Final.fbx");
        public const string OutputFolder = "Assets/MascotBot";
        public const string PrefabPath = OutputFolder + "/MascotBot.prefab";

        static string HeadTex => Locate(HeadTexGuid, "Mascot_Head_BaseColor.png");
        static string HandsTex => Locate(HandsTexGuid, "Mascot_Hands_BaseColor.png");
        static string BackTex => Locate(BackTexGuid, "Mascot_Back_BaseColor.png");

        static string Locate(string guid, string fileName)
        {
            string path = AssetDatabase.GUIDToAssetPath(guid);
            if (!string.IsNullOrEmpty(path) && File.Exists(path)) return path;

            // The GUID changed (the file was re-imported without its .meta): fall back to the file name.
            string name = Path.GetFileNameWithoutExtension(fileName);
            foreach (string found in AssetDatabase.FindAssets(name, new[] { "Assets", "Packages" }))
            {
                string p = AssetDatabase.GUIDToAssetPath(found);
                if (Path.GetFileName(p) == fileName) return p;
            }
            return null;
        }

        // ------------------------------------------------------------------ Menus

        [MenuItem("GameObject/Invision XR/Mascot Bot", false, 10)]
        [MenuItem("Tools/Mascot Bot/Add Mascot Bot To Scene", false, 0)]
        public static void AddToSceneMenu()
        {
            GameObject bot = CreateInScene();
            if (bot == null) return;
            Selection.activeGameObject = bot;
            EditorGUIUtility.PingObject(bot);
        }

        [MenuItem("Tools/Mascot Bot/Create Demo Scene", false, 1)]
        public static void CreateDemoSceneMenu()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            CreateDemoScene();
        }

        [MenuItem("Tools/Mascot Bot/Set Up Selected Model As Mascot", false, 20)]
        public static void SetUpSelectedMenu()
        {
            GameObject go = Selection.activeGameObject;
            if (go == null) return;
            Undo.RegisterFullObjectHierarchyUndo(go, "Set Up Mascot");
            AddComponents(go, null, false);
            Selection.activeGameObject = go;
        }

        [MenuItem("Tools/Mascot Bot/Set Up Selected Model As Mascot", true)]
        static bool SetUpSelectedValidate()
        {
            return Selection.activeGameObject != null && Selection.activeGameObject.scene.IsValid();
        }

        [MenuItem("Tools/Mascot Bot/Rebuild Materials For Current Render Pipeline", false, 21)]
        public static void RebuildMaterialsMenu()
        {
            BuildMaterials(true);
            AssetDatabase.SaveAssets();
            Debug.Log("Mascot Bot: materials rebuilt for " + PipelineName() + " in " + OutputFolder + "/Materials.");
        }

        // ------------------------------------------------------------------ Build

        /// <summary>Creates the shipped mascot in the open scene and saves it as a prefab in Assets/MascotBot.</summary>
        public static GameObject CreateInScene(bool savePrefab = true)
        {
            GameObject existing = AssetDatabase.LoadAssetAtPath<GameObject>(PrefabPath);
            GameObject root;

            if (existing != null && existing.GetComponent<MascotBot>() != null)
            {
                root = (GameObject)PrefabUtility.InstantiatePrefab(existing);
            }
            else
            {
                string modelPath = ModelPath;
                GameObject model = string.IsNullOrEmpty(modelPath) ? null : AssetDatabase.LoadAssetAtPath<GameObject>(modelPath);
                if (model == null)
                {
                    Debug.LogError("Mascot Bot: the model SM_Mascot_Final.fbx is missing from the project. Re-import the Mascot Bot package.");
                    return null;
                }

                root = new GameObject("MascotBot");
                GameObject instance = (GameObject)PrefabUtility.InstantiatePrefab(model);
                instance.name = "Model";
                instance.transform.SetParent(root.transform, false);

                Materials mats = BuildMaterials(false);
                AssignMaterials(instance, mats);
                AddComponents(root, mats, true);

                if (savePrefab)
                {
                    EnsureFolder(OutputFolder);
                    root = PrefabUtility.SaveAsPrefabAssetAndConnect(root, PrefabPath, InteractionMode.AutomatedAction);
                }
            }

            Undo.RegisterCreatedObjectUndo(root, "Add Mascot Bot");
            PlaceInFrontOfView(root.transform);
            return root;
        }

        /// <summary>Adds and wires every mascot component on a root that already contains a model.</summary>
        public static void AddComponents(GameObject root, Materials mats, bool shippedModel)
        {
            MascotRig rig = GetOrAdd<MascotRig>(root);
            rig.AutoBind();
            if (shippedModel)
            {
                // Measured on the shipped model: the arms hinge on ball joints either side of the body.
                rig.bodyPivot = Vector3.zero;
                rig.leftShoulder = new Vector3(-0.115f, 0f, 0f);
                rig.rightShoulder = new Vector3(0.115f, 0f, 0f);
            }

            // Voice.
            Transform voiceT = root.transform.Find("Voice");
            if (voiceT == null)
            {
                voiceT = new GameObject("Voice").transform;
                voiceT.SetParent(root.transform, false);
                Vector3 mouth = rig.bodyPivot;
                if (rig.faceRenderer != null) mouth = root.transform.InverseTransformPoint(rig.faceRenderer.bounds.center);
                voiceT.localPosition = mouth;
            }
            AudioSource voice = GetOrAdd<AudioSource>(voiceT.gameObject);
            voice.playOnAwake = false;
            voice.spatialBlend = 1f;
            voice.minDistance = 1f;
            voice.maxDistance = 20f;
            voice.dopplerLevel = 0f;
            rig.AddBodyPart(voiceT);

            GetOrAdd<MascotFlight>(root);
            GetOrAdd<MascotMotion>(root);

            MascotLipSync lip = GetOrAdd<MascotLipSync>(root);
            lip.audioSource = voice;

            MascotSpeech speech = GetOrAdd<MascotSpeech>(root);
            speech.audioSource = voice;

            MascotFace face = GetOrAdd<MascotFace>(root);
            face.faceRenderer = rig.faceRenderer;
            if (rig.faceRenderer != null && (rig.faceRenderer.sharedMaterial == null || rig.faceRenderer.sharedMaterial.shader.name != "MascotBot/Face"))
            {
                if (mats == null) mats = BuildMaterials(false);
                rig.faceRenderer.sharedMaterial = mats.face;
            }

            if (shippedModel)
            {
                if (mats == null) mats = BuildMaterials(false);
                MascotThruster thruster = GetOrAdd<MascotThruster>(root);
                thruster.flameMaterial = mats.flame;
                // Measure the two exhaust discs on the mesh; fall back to known positions if that fails.
                Vector3 posL = new Vector3(-0.088f, -0.15f, -0.085f), dirL = new Vector3(-0.22f, -1f, -0.42f);
                Vector3 posR = new Vector3(0.088f, -0.15f, -0.085f), dirR = new Vector3(0.22f, -1f, -0.42f);
                float radius = 0.03f;
                foreach (MeshFilter mf in root.GetComponentsInChildren<MeshFilter>(true))
                {
                    if (!mf.name.ToLowerInvariant().Contains("exhaust") || mf.sharedMesh == null) continue;
                    MeasureNozzle(root.transform, rig.bodyPivot, mf, -1f, ref posL, ref dirL, ref radius);
                    MeasureNozzle(root.transform, rig.bodyPivot, mf, 1f, ref posR, ref dirR, ref radius);
                    break;
                }
                thruster.flameRadius = radius * 0.62f;
                thruster.flameLength = radius * 3.4f;
                thruster.nozzles = new[]
                {
                    Nozzle(root.transform, rig, "Nozzle_L", posL, dirL),
                    Nozzle(root.transform, rig, "Nozzle_R", posR, dirR)
                };
            }

            GetOrAdd<MascotBot>(root);
            face.Apply();
            EditorUtility.SetDirty(root);
        }

        // Finds the centre, facing and size of the exhaust disc on one side (side = -1 left, +1 right).
        static void MeasureNozzle(Transform root, Vector3 bodyPivot, MeshFilter mf, float side, ref Vector3 pos, ref Vector3 dir, ref float radius)
        {
            Mesh mesh = mf.sharedMesh;
            Vector3[] verts = mesh.vertices;
            Vector3[] normals = mesh.normals;
            if (verts == null || verts.Length == 0) return;

            Matrix4x4 toRoot = root.worldToLocalMatrix * mf.transform.localToWorldMatrix;
            Vector3 min = Vector3.positiveInfinity, max = Vector3.negativeInfinity, normalSum = Vector3.zero;
            int count = 0;
            for (int i = 0; i < verts.Length; i++)
            {
                Vector3 p = toRoot.MultiplyPoint3x4(verts[i]);
                if (p.x * side <= 0.005f) continue;
                min = Vector3.Min(min, p);
                max = Vector3.Max(max, p);
                if (normals != null && normals.Length == verts.Length) normalSum += toRoot.MultiplyVector(normals[i]);
                count++;
            }
            if (count < 3) return;

            Vector3 centre = (min + max) * 0.5f;
            Vector3 outward = (centre - bodyPivot).normalized;
            Vector3 facing = normalSum.sqrMagnitude > 1e-6f ? normalSum.normalized : outward;
            if (Vector3.Dot(facing, outward) < 0.2f) facing = outward;

            Vector3 size = max - min;
            float r = Mathf.Max(size.x, Mathf.Max(size.y, size.z)) * 0.5f;
            if (r < 0.002f) return;

            dir = facing;
            pos = centre + facing * (r * 0.1f);
            radius = r;
        }

        static Transform Nozzle(Transform root, MascotRig rig, string name, Vector3 localPos, Vector3 localDir)
        {
            Transform t = root.Find(name);
            if (t == null)
            {
                t = new GameObject(name).transform;
                t.SetParent(root, false);
            }
            t.localPosition = localPos;
            Vector3 d = localDir.normalized;
            t.localRotation = Quaternion.LookRotation(d, Mathf.Abs(d.z) > 0.9f ? Vector3.up : Vector3.forward);
            rig.AddBodyPart(t);
            return t;
        }

        // -------------------------------------------------------------- Materials

        public class Materials
        {
            public Material head, hands, back, face, flame;
        }

        public static Materials BuildMaterials(bool overwrite)
        {
            string folder = OutputFolder + "/Materials";
            EnsureFolder(folder);

            Materials m = new Materials();
            m.head = Lit(folder + "/Mascot_Head.mat", HeadTex, Color.white, 0.72f, 0.05f, overwrite);
            m.hands = Lit(folder + "/Mascot_Hands.mat", HandsTex, Color.white, 0.6f, 0.1f, overwrite);
            m.back = Lit(folder + "/Mascot_Back.mat", BackTex, Color.white, 0.55f, 0.2f, overwrite);
            m.face = Custom(folder + "/Mascot_Face.mat", "MascotBot/Face", overwrite);
            m.flame = Custom(folder + "/Mascot_Flame.mat", "MascotBot/Glow", overwrite);
            return m;
        }

        static void AssignMaterials(GameObject model, Materials m)
        {
            foreach (Renderer r in model.GetComponentsInChildren<Renderer>(true))
            {
                string n = r.name.ToLowerInvariant();
                Material mat;
                if (n.Contains("face")) mat = m.face;
                else if (n.Contains("head")) mat = m.head;
                else if (n.Contains("back")) mat = m.back;
                else mat = m.hands;

                Material[] shared = r.sharedMaterials;
                for (int i = 0; i < shared.Length; i++) shared[i] = mat;
                r.sharedMaterials = shared;
            }
        }

        static string PipelineName()
        {
            RenderPipelineAsset rp = GraphicsSettings.currentRenderPipeline;
            if (rp == null) return "Built-in";
            string type = rp.GetType().Name;
            if (type.Contains("Universal")) return "URP";
            if (type.Contains("HD")) return "HDRP";
            return type;
        }

        static Shader LitShader()
        {
            Shader s = null;
            switch (PipelineName())
            {
                case "URP": s = Shader.Find("Universal Render Pipeline/Lit"); break;
                case "HDRP": s = Shader.Find("HDRP/Lit"); break;
                case "Built-in": s = Shader.Find("Standard"); break;
            }
            if (s == null && GraphicsSettings.currentRenderPipeline != null) s = GraphicsSettings.currentRenderPipeline.defaultShader;
            if (s == null) s = Shader.Find("Standard");
            return s;
        }

        static Material Lit(string path, string texturePath, Color color, float smoothness, float metallic, bool overwrite)
        {
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            Shader shader = LitShader();
            if (mat == null)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, path);
            }
            else if (!overwrite)
            {
                return mat;
            }
            else
            {
                mat.shader = shader;
            }

            Texture2D tex = string.IsNullOrEmpty(texturePath) ? null : AssetDatabase.LoadAssetAtPath<Texture2D>(texturePath);
            foreach (string p in new[] { "_MainTex", "_BaseMap", "_BaseColorMap" })
                if (mat.HasProperty(p)) mat.SetTexture(p, tex);
            foreach (string p in new[] { "_Color", "_BaseColor" })
                if (mat.HasProperty(p)) mat.SetColor(p, color);
            foreach (string p in new[] { "_Glossiness", "_Smoothness" })
                if (mat.HasProperty(p)) mat.SetFloat(p, smoothness);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);

            EditorUtility.SetDirty(mat);
            return mat;
        }

        static Material Custom(string path, string shaderName, bool overwrite)
        {
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            Shader shader = Shader.Find(shaderName);
            if (shader == null)
            {
                Debug.LogError("Mascot Bot: shader '" + shaderName + "' is missing from the package.");
                return mat;
            }
            if (mat == null)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, path);
            }
            else if (overwrite)
            {
                mat.shader = shader;
                EditorUtility.SetDirty(mat);
            }
            return mat;
        }

        // ------------------------------------------------------------- Demo scene

        public static void CreateDemoScene()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);

            Camera cam = Camera.main;
            if (cam != null)
            {
                cam.transform.SetPositionAndRotation(new Vector3(0f, 1.5f, 0f), Quaternion.identity);
                cam.nearClipPlane = 0.05f;
            }

            GameObject floor = GameObject.CreatePrimitive(PrimitiveType.Plane);
            floor.name = "Floor";
            floor.transform.localScale = new Vector3(2f, 1f, 2f);

            Transform a = Marker("Left Stand", new Vector3(-1.4f, 1.35f, 2.6f));
            Transform b = Marker("Right Stand", new Vector3(1.4f, 1.2f, 2.6f));
            Transform c = Marker("Far Point", new Vector3(0f, 1.8f, 4.5f));

            GameObject bot = CreateInScene();
            if (bot != null)
            {
                bot.transform.position = new Vector3(0.45f, 1.38f, 1.0f);
                bot.transform.rotation = Quaternion.Euler(0f, 180f, 0f);
                MascotDemoPanel panel = bot.AddComponent<MascotDemoPanel>();
                panel.bot = bot.GetComponent<MascotBot>();
                panel.flyPoints = new[] { a, b, c };
            }

            EnsureFolder(OutputFolder + "/Demo");
            EditorSceneManager.SaveScene(scene, OutputFolder + "/Demo/MascotBotDemo.unity");
            if (bot != null) Selection.activeGameObject = bot;
        }

        static Transform Marker(string name, Vector3 pos)
        {
            GameObject stand = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            stand.name = name;
            float h = pos.y - 0.45f;
            stand.transform.position = new Vector3(pos.x, h * 0.5f, pos.z);
            stand.transform.localScale = new Vector3(0.25f, h * 0.5f, 0.25f);

            GameObject point = new GameObject(name + " Point");
            point.transform.position = pos;
            return point.transform;
        }

        // ---------------------------------------------------------------- Helpers

        static void PlaceInFrontOfView(Transform t)
        {
            Camera cam = Camera.main;
            if (cam != null)
            {
                Vector3 fwd = cam.transform.forward;
                fwd.y = 0f;
                if (fwd.sqrMagnitude < 0.01f) fwd = Vector3.forward;
                fwd.Normalize();
                t.position = cam.transform.position + fwd * 1.0f + Vector3.Cross(Vector3.up, fwd) * 0.45f - Vector3.up * 0.12f;
                t.rotation = Quaternion.LookRotation(-fwd);
                return;
            }

            SceneView view = SceneView.lastActiveSceneView;
            t.position = view != null ? view.pivot : new Vector3(0f, 1.4f, 0f);
        }

        static T GetOrAdd<T>(GameObject go) where T : Component
        {
            T c = go.GetComponent<T>();
            return c != null ? c : go.AddComponent<T>();
        }

        static void EnsureFolder(string path)
        {
            if (AssetDatabase.IsValidFolder(path)) return;
            string parent = Path.GetDirectoryName(path).Replace('\\', '/');
            if (!AssetDatabase.IsValidFolder(parent)) EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, Path.GetFileName(path));
        }
    }
}

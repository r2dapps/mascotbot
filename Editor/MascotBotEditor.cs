using UnityEditor;
using UnityEngine;

namespace InvisionXR.Mascot.EditorTools
{
    /// <summary>Adds a test panel to the MascotBot inspector so everything can be tried in Play mode.</summary>
    [CustomEditor(typeof(MascotBot))]
    public class MascotBotEditor : Editor
    {
        static string _text = "Hello! [wave] I am your guide. Let's get started.";
        static AudioClip _clip;

        public override void OnInspectorGUI()
        {
            DrawDefaultInspector();
            MascotBot bot = (MascotBot)target;

            EditorGUILayout.Space();
            EditorGUILayout.LabelField("Try it", EditorStyles.boldLabel);

            if (!Application.isPlaying)
            {
                EditorGUILayout.HelpBox("Press Play to test speech, expressions, gestures and flight from here.", MessageType.Info);
                if (GUILayout.Button("Re-detect model parts"))
                {
                    MascotRig rig = bot.GetComponent<MascotRig>();
                    if (rig != null)
                    {
                        Undo.RecordObject(rig, "Re-detect model parts");
                        rig.AutoBind();
                        EditorUtility.SetDirty(rig);
                    }
                }
                return;
            }

            _text = EditorGUILayout.TextArea(_text, GUILayout.MinHeight(40));
            _clip = (AudioClip)EditorGUILayout.ObjectField("Voice clip (optional)", _clip, typeof(AudioClip), false);

            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Say"))
            {
                if (_clip != null && !string.IsNullOrEmpty(_text)) bot.Say(_text, _clip);
                else if (_clip != null) bot.Say(_clip);
                else bot.Say(_text);
            }
            if (GUILayout.Button("Stop")) bot.StopSpeaking();
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.LabelField("Expression");
            Buttons(System.Enum.GetNames(typeof(MascotExpression)), 0, n => bot.SetExpression(n));

            EditorGUILayout.LabelField("Gesture");
            Buttons(System.Enum.GetNames(typeof(MascotGesture)), 1, n => bot.Play(n));

            EditorGUILayout.LabelField("Flight");
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Follow player")) bot.FollowPlayer();
            if (GUILayout.Button("Stay")) bot.Stay();
            EditorGUILayout.EndHorizontal();
        }

        static void Buttons(string[] names, int skip, System.Action<string> onClick)
        {
            const int perRow = 4;
            for (int i = skip; i < names.Length; i += perRow)
            {
                EditorGUILayout.BeginHorizontal();
                for (int j = i; j < Mathf.Min(i + perRow, names.Length); j++)
                {
                    if (GUILayout.Button(names[j])) onClick(names[j]);
                }
                EditorGUILayout.EndHorizontal();
            }
        }
    }
}

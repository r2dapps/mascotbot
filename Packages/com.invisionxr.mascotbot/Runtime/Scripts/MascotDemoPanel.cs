using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>
    /// On-screen buttons for trying the bot in the editor without a headset.
    /// Not meant for shipping: remove it, or call the same MascotBot methods from your own code.
    /// </summary>
    [AddComponentMenu("Invision XR/Mascot Bot/Mascot Demo Panel")]
    public class MascotDemoPanel : MonoBehaviour
    {
        public MascotBot bot;

        [TextArea(2, 4)]
        public string text = "Hello! [wave] I am your training guide. Follow me and I will show you around.";

        [Tooltip("Optional voice clips to test audio lip sync.")]
        public AudioClip[] clips = new AudioClip[0];

        [Tooltip("Optional spots to fly to.")]
        public Transform[] flyPoints = new Transform[0];

        string _subtitle = string.Empty;
        Vector2 _scroll;

        void Awake()
        {
            if (bot == null) bot = GetComponent<MascotBot>();
        }

        void OnEnable()
        {
            if (bot == null) return;
            MascotSpeech speech = bot.GetComponent<MascotSpeech>();
            if (speech != null) speech.onSubtitle.AddListener(OnSubtitle);
        }

        void OnDisable()
        {
            if (bot == null) return;
            MascotSpeech speech = bot.GetComponent<MascotSpeech>();
            if (speech != null) speech.onSubtitle.RemoveListener(OnSubtitle);
        }

        void OnSubtitle(string s)
        {
            _subtitle = s;
        }

        void OnGUI()
        {
            if (bot == null) return;

            GUILayout.BeginArea(new Rect(10, 10, 300, Screen.height - 20), GUI.skin.box);
            _scroll = GUILayout.BeginScrollView(_scroll);

            GUILayout.Label("<b>Mascot Bot</b>", new GUIStyle(GUI.skin.label) { richText = true });

            GUILayout.Label("Say (text can hold [tags])");
            text = GUILayout.TextArea(text, GUILayout.MinHeight(54));
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("Say")) bot.Say(text);
            if (GUILayout.Button("Stop")) bot.StopSpeaking();
            GUILayout.EndHorizontal();

            for (int i = 0; i < clips.Length; i++)
            {
                if (clips[i] != null && GUILayout.Button("Play clip: " + clips[i].name)) bot.Say(clips[i]);
            }

            GUILayout.Space(6);
            GUILayout.Label("Expression");
            Grid(System.Enum.GetNames(typeof(MascotExpression)), n => bot.SetExpression(n));

            GUILayout.Space(6);
            GUILayout.Label("Gesture");
            Grid(System.Enum.GetNames(typeof(MascotGesture)), n => bot.Play(n), 1);

            GUILayout.Space(6);
            GUILayout.Label("Flight");
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("Follow me")) bot.FollowPlayer();
            if (GUILayout.Button("Stay")) bot.Stay();
            GUILayout.EndHorizontal();
            for (int i = 0; i < flyPoints.Length; i++)
            {
                if (flyPoints[i] != null && GUILayout.Button("Fly to " + flyPoints[i].name)) bot.FlyTo(flyPoints[i]);
            }

            if (bot.Face != null)
            {
                GUILayout.Space(6);
                bool bars = bot.Face.mouthStyle == MouthStyle.Bars;
                bool nowBars = GUILayout.Toggle(bars, " Equalizer mouth");
                if (nowBars != bars) bot.Face.mouthStyle = nowBars ? MouthStyle.Bars : MouthStyle.Shape;
            }

            GUILayout.EndScrollView();
            GUILayout.EndArea();

            if (bot.IsSpeaking && !string.IsNullOrEmpty(_subtitle))
            {
                GUIStyle style = new GUIStyle(GUI.skin.box) { fontSize = 18, wordWrap = true, alignment = TextAnchor.MiddleCenter };
                float w = Mathf.Min(700f, Screen.width - 340f);
                GUI.Box(new Rect((Screen.width + 320f - w) * 0.5f, Screen.height - 90f, w, 70f), _subtitle, style);
            }
        }

        static void Grid(string[] names, System.Action<string> onClick, int skip = 0)
        {
            const int perRow = 3;
            int col = 0;
            GUILayout.BeginHorizontal();
            for (int i = skip; i < names.Length; i++)
            {
                if (col == perRow)
                {
                    GUILayout.EndHorizontal();
                    GUILayout.BeginHorizontal();
                    col = 0;
                }
                if (GUILayout.Button(names[i], GUILayout.Width(90))) onClick(names[i]);
                col++;
            }
            GUILayout.EndHorizontal();
        }
    }
}

namespace InvisionXR.Mascot
{
    /// <summary>Face presets shown on the screen visor.</summary>
    public enum MascotExpression
    {
        Neutral,
        Happy,
        Excited,
        Sad,
        Angry,
        Surprised,
        Sleepy,
        Thinking,
        Wink
    }

    /// <summary>Procedural body gestures.</summary>
    public enum MascotGesture
    {
        None,
        Wave,
        Nod,
        Shake,
        Celebrate,
        Think,
        Present,
        Point,
        Spin,
        Shrug
    }

    /// <summary>Mouth shapes (the 15 standard visemes).</summary>
    public enum Viseme
    {
        Sil, PP, FF, TH, DD, KK, CH, SS, NN, RR, AA, E, IH, OH, OU
    }

    public enum MouthStyle
    {
        /// <summary>A glowing line that opens into a rounded mouth.</summary>
        Shape = 0,
        /// <summary>Equalizer bars, like a voice visualiser.</summary>
        Bars = 1
    }

    public enum FlightMode
    {
        /// <summary>Hover where it is.</summary>
        Stay,
        /// <summary>Keep a comfortable spot next to the target (usually the player's head).</summary>
        Follow,
        /// <summary>Fly to a point or transform, then hover there.</summary>
        MoveTo
    }
}

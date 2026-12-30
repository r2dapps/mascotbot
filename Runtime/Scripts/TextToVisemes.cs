using System.Collections.Generic;
using System.Globalization;
using System.Text;
using UnityEngine;

namespace InvisionXR.Mascot
{
    /// <summary>One mouth shape on the timeline.</summary>
    public struct VisemeKey
    {
        public Viseme viseme;
        public float time;
        public float duration;
    }

    /// <summary>A word and when it is spoken. Used for subtitles and inline tags.</summary>
    public struct WordMark
    {
        public string word;
        public float time;
        /// <summary>Index in the text just after this word, so text.Substring(0, endIndex) is "everything said so far".</summary>
        public int endIndex;
        public int startIndex;
    }

    /// <summary>The mouth shapes for a whole sentence.</summary>
    public class VisemeTrack
    {
        public readonly List<VisemeKey> keys = new List<VisemeKey>();
        public readonly List<WordMark> words = new List<WordMark>();
        public float duration;

        /// <summary>Stretches or squeezes the track so speech runs from startTime to endTime.</summary>
        public void Fit(float startTime, float endTime)
        {
            if (duration <= 1e-4f) return;
            float scale = Mathf.Max(0.05f, endTime - startTime) / duration;
            for (int i = 0; i < keys.Count; i++)
            {
                VisemeKey k = keys[i];
                k.time = startTime + k.time * scale;
                k.duration *= scale;
                keys[i] = k;
            }
            for (int i = 0; i < words.Count; i++)
            {
                WordMark w = words[i];
                w.time = startTime + w.time * scale;
                words[i] = w;
            }
            duration = endTime;
        }

        /// <summary>Mouth shape at a time. open is 0..1, width is 0 (pursed) .. 1 (wide).</summary>
        public void Sample(float time, ref int cursor, out float open, out float width, out Viseme viseme)
        {
            open = 0f;
            width = 0.5f;
            viseme = Viseme.Sil;
            int n = keys.Count;
            if (n == 0) return;

            cursor = Mathf.Clamp(cursor, 0, n - 1);
            while (cursor > 0 && keys[cursor].time > time) cursor--;
            while (cursor < n - 1 && keys[cursor + 1].time <= time) cursor++;

            VisemeKey k = keys[cursor];
            if (time < k.time || time > k.time + k.duration + 0.12f) return;

            viseme = k.viseme;
            VisemeShapes.Get(k.viseme, out open, out width);

            // Ease into the next shape over the last part of this one, so the mouth never snaps.
            if (cursor < n - 1)
            {
                VisemeKey next = keys[cursor + 1];
                float blend = Mathf.Min(0.07f, k.duration * 0.6f);
                float into = (time - (next.time - blend)) / Mathf.Max(1e-4f, blend);
                if (into > 0f && next.time - (k.time + k.duration) < 0.05f)
                {
                    VisemeShapes.Get(next.viseme, out float o2, out float w2);
                    float s = Mathf.SmoothStep(0f, 1f, Mathf.Clamp01(into)) * 0.5f;
                    open = Mathf.Lerp(open, o2, s);
                    width = Mathf.Lerp(width, w2, s);
                }
            }
        }
    }

    public static class VisemeShapes
    {
        /// <summary>Mouth opening (0..1) and width (0 pursed .. 1 wide) for a viseme.</summary>
        public static void Get(Viseme v, out float open, out float width)
        {
            switch (v)
            {
                case Viseme.PP: open = 0.0f; width = 0.42f; break;
                case Viseme.FF: open = 0.12f; width = 0.55f; break;
                case Viseme.TH: open = 0.2f; width = 0.55f; break;
                case Viseme.DD: open = 0.3f; width = 0.6f; break;
                case Viseme.KK: open = 0.36f; width = 0.55f; break;
                case Viseme.CH: open = 0.3f; width = 0.3f; break;
                case Viseme.SS: open = 0.16f; width = 0.72f; break;
                case Viseme.NN: open = 0.22f; width = 0.55f; break;
                case Viseme.RR: open = 0.3f; width = 0.32f; break;
                case Viseme.AA: open = 1.0f; width = 0.6f; break;
                case Viseme.E: open = 0.55f; width = 0.82f; break;
                case Viseme.IH: open = 0.4f; width = 0.9f; break;
                case Viseme.OH: open = 0.78f; width = 0.28f; break;
                case Viseme.OU: open = 0.42f; width = 0.12f; break;
                default: open = 0f; width = 0.5f; break;
            }
        }

        public static bool IsVowel(Viseme v)
        {
            return v == Viseme.AA || v == Viseme.E || v == Viseme.IH || v == Viseme.OH || v == Viseme.OU;
        }
    }

    /// <summary>
    /// Turns written text into timed mouth shapes. Tuned for English spelling; other languages and scripts
    /// still produce natural-looking talking because every letter maps to a mouth shape.
    /// </summary>
    public static class TextToVisemes
    {
        const float VowelTime = 0.105f;
        const float ConsonantTime = 0.062f;
        const float WordGap = 0.035f;

        /// <param name="text">What is being said.</param>
        /// <param name="rate">Speaking speed. 1 is a normal pace, 1.5 is fast, 0.7 is slow.</param>
        public static VisemeTrack Build(string text, float rate = 1f)
        {
            VisemeTrack track = new VisemeTrack();
            if (string.IsNullOrEmpty(text)) return track;
            rate = Mathf.Max(0.1f, rate);

            float t = 0f;
            int i = 0;
            int n = text.Length;
            List<Viseme> buffer = new List<Viseme>(16);
            List<float> weights = new List<float>(16);

            while (i < n)
            {
                char c = text[i];

                if (char.IsLetter(c) || c == '\'')
                {
                    int start = i;
                    while (i < n && (char.IsLetter(text[i]) || text[i] == '\'' || text[i] == '\u2019')) i++;
                    string word = text.Substring(start, i - start);
                    AddWord(track, word, start, i, ref t, rate, buffer, weights);
                }
                else if (char.IsDigit(c))
                {
                    int start = i;
                    while (i < n && (char.IsDigit(text[i]) || ((text[i] == '.' || text[i] == ',') && i + 1 < n && char.IsDigit(text[i + 1])))) i++;
                    string spoken = NumberToWords(text.Substring(start, i - start));
                    string[] parts = spoken.Split(' ');
                    for (int p = 0; p < parts.Length; p++)
                    {
                        if (parts[p].Length > 0) AddWord(track, parts[p], start, i, ref t, rate, buffer, weights, p == 0);
                    }
                }
                else
                {
                    switch (c)
                    {
                        case '.': case '!': case '?': case '\n': t += 0.36f / rate; break;
                        case ',': case ';': case ':': t += 0.2f / rate; break;
                        case '-': case '\u2013': case '\u2014': case '(': case ')': t += 0.1f / rate; break;
                    }
                    i++;
                }
            }

            track.duration = t;
            return track;
        }

        static void AddWord(VisemeTrack track, string word, int start, int end, ref float t, float rate,
            List<Viseme> buffer, List<float> weights, bool mark = true)
        {
            buffer.Clear();
            weights.Clear();
            WordToVisemes(word, buffer, weights);
            if (buffer.Count == 0) return;

            if (mark) track.words.Add(new WordMark { word = word, time = t, startIndex = start, endIndex = end });

            for (int k = 0; k < buffer.Count; k++)
            {
                float d = (VisemeShapes.IsVowel(buffer[k]) ? VowelTime : ConsonantTime) * weights[k] / rate;
                track.keys.Add(new VisemeKey { viseme = buffer[k], time = t, duration = d });
                t += d;
            }
            t += WordGap / rate;
        }

        static bool IsVowelChar(char c)
        {
            return c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u' || c == 'y';
        }

        static string Fold(string word)
        {
            // Strip accents so é, ü, ñ and friends read as their base letters.
            string d = word.ToLowerInvariant().Normalize(NormalizationForm.FormD);
            StringBuilder sb = new StringBuilder(d.Length);
            for (int i = 0; i < d.Length; i++)
            {
                char c = d[i];
                if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
                if (c == '\'' || c == '\u2019') continue;
                sb.Append(c);
            }
            return sb.ToString();
        }

        static void WordToVisemes(string raw, List<Viseme> o, List<float> w)
        {
            string s = Fold(raw);
            int n = s.Length;
            int vowelCount = 0;
            for (int k = 0; k < n; k++) if (IsVowelChar(s[k])) vowelCount++;

            int i = 0;
            while (i < n)
            {
                char c = s[i];
                char c1 = i + 1 < n ? s[i + 1] : '\0';
                char c2 = i + 2 < n ? s[i + 2] : '\0';

                if (c > 'z' || c < 'a')
                {
                    // Not a Latin letter: pick a shape from the character so speech still has rhythm.
                    int code = c;
                    if ((code & 1) == 0) Add(o, w, (Viseme)(1 + code % 9), 0.8f);
                    Add(o, w, (Viseme)(10 + (code / 2) % 5), 1f);
                    i++;
                    continue;
                }

                // Three letters.
                if (c == 't' && c1 == 'c' && c2 == 'h') { Add(o, w, Viseme.CH, 1.1f); i += 3; continue; }
                if (c == 'i' && c1 == 'g' && c2 == 'h') { Add(o, w, Viseme.AA, 0.8f); Add(o, w, Viseme.IH, 0.6f); i += 3; continue; }

                // Two letters.
                if (c1 != '\0')
                {
                    bool two = true;
                    switch (c)
                    {
                        case 's' when c1 == 'h': Add(o, w, Viseme.CH, 1.1f); break;
                        case 'c' when c1 == 'h': Add(o, w, Viseme.CH, 1.1f); break;
                        case 't' when c1 == 'h': Add(o, w, Viseme.TH, 1f); break;
                        case 'p' when c1 == 'h': Add(o, w, Viseme.FF, 1f); break;
                        case 'w' when c1 == 'h': Add(o, w, Viseme.OU, 0.6f); break;
                        case 'c' when c1 == 'k': Add(o, w, Viseme.KK, 1f); break;
                        case 'n' when c1 == 'g': Add(o, w, Viseme.NN, 1.1f); break;
                        case 'q' when c1 == 'u': Add(o, w, Viseme.KK, 0.8f); Add(o, w, Viseme.OU, 0.5f); break;
                        case 'g' when c1 == 'h': break; // silent, as in "light", "though"
                        case 'k' when c1 == 'n' && i == 0: Add(o, w, Viseme.NN, 1f); break;
                        case 'w' when c1 == 'r' && i == 0: Add(o, w, Viseme.RR, 1f); break;
                        case 'o' when c1 == 'o': Add(o, w, Viseme.OU, 1.25f); break;
                        case 'o' when c1 == 'u' || c1 == 'w': Add(o, w, Viseme.AA, 0.7f); Add(o, w, Viseme.OU, 0.6f); break;
                        case 'e' when c1 == 'e' || c1 == 'a': Add(o, w, Viseme.IH, 1.25f); break;
                        case 'a' when c1 == 'i' || c1 == 'y': Add(o, w, Viseme.E, 0.8f); Add(o, w, Viseme.IH, 0.5f); break;
                        case 'e' when c1 == 'i' || c1 == 'y': Add(o, w, Viseme.E, 0.8f); Add(o, w, Viseme.IH, 0.5f); break;
                        case 'o' when c1 == 'a': Add(o, w, Viseme.OH, 1.25f); break;
                        case 'o' when c1 == 'i' || c1 == 'y': Add(o, w, Viseme.OH, 0.8f); Add(o, w, Viseme.IH, 0.5f); break;
                        case 'a' when c1 == 'u' || c1 == 'w': Add(o, w, Viseme.OH, 1.2f); break;
                        case 'i' when c1 == 'e': Add(o, w, Viseme.IH, 1.2f); break;
                        case 'e' when c1 == 'r' && i + 2 == n: Add(o, w, Viseme.RR, 1.1f); break;
                        default: two = false; break;
                    }
                    if (two) { i += 2; continue; }

                    // Doubled consonant sounds once.
                    if (c == c1 && !IsVowelChar(c)) { i++; continue; }
                }

                switch (c)
                {
                    case 'a': Add(o, w, Viseme.AA, 1f); break;
                    case 'e':
                        // Silent final e: "make", "time".
                        if (i == n - 1 && n > 2 && vowelCount > 1 && !IsVowelChar(s[i - 1])) break;
                        Add(o, w, Viseme.E, 1f);
                        break;
                    case 'i': Add(o, w, Viseme.IH, 1f); break;
                    case 'y': Add(o, w, Viseme.IH, i == 0 ? 0.6f : 1f); break;
                    case 'o': Add(o, w, Viseme.OH, 1f); break;
                    case 'u':
                        // "but", "up" open the mouth; "blue", "use" purse it.
                        if (c1 != '\0' && !IsVowelChar(c1) && (c2 == '\0' || !IsVowelChar(c2))) Add(o, w, Viseme.AA, 0.8f);
                        else Add(o, w, Viseme.OU, 1f);
                        break;
                    case 'b': case 'p': case 'm': Add(o, w, Viseme.PP, 1.1f); break;
                    case 'f': case 'v': Add(o, w, Viseme.FF, 1f); break;
                    case 'd': case 't': Add(o, w, Viseme.DD, 0.9f); break;
                    case 'n': case 'l': Add(o, w, Viseme.NN, 1f); break;
                    case 'c':
                        Add(o, w, (c1 == 'e' || c1 == 'i' || c1 == 'y') ? Viseme.SS : Viseme.KK, 1f);
                        break;
                    case 'k': case 'g': case 'q': Add(o, w, Viseme.KK, 1f); break;
                    case 'x': Add(o, w, Viseme.KK, 0.7f); Add(o, w, Viseme.SS, 0.7f); break;
                    case 's': case 'z': Add(o, w, Viseme.SS, 1f); break;
                    case 'j': Add(o, w, Viseme.CH, 1f); break;
                    case 'r': Add(o, w, Viseme.RR, 1f); break;
                    case 'w': Add(o, w, Viseme.OU, 0.6f); break;
                    case 'h': break; // breath only, the mouth takes the next vowel's shape
                }
                i++;
            }
        }

        static void Add(List<Viseme> o, List<float> w, Viseme v, float weight)
        {
            // Merge repeats so the mouth does not stutter on the same shape.
            int last = o.Count - 1;
            if (last >= 0 && o[last] == v)
            {
                w[last] += weight * 0.5f;
                return;
            }
            o.Add(v);
            w.Add(weight);
        }

        static readonly string[] Ones =
        {
            "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
            "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"
        };

        static readonly string[] Tens = { "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety" };

        /// <summary>"42" becomes "forty two", so numbers get real mouth shapes.</summary>
        public static string NumberToWords(string digits)
        {
            digits = digits.Replace(",", "");
            string whole = digits;
            string fraction = null;
            int dot = digits.IndexOf('.');
            if (dot >= 0)
            {
                whole = digits.Substring(0, dot);
                fraction = digits.Substring(dot + 1);
            }

            StringBuilder sb = new StringBuilder();
            if (whole.Length > 9 || !long.TryParse(whole, out long value))
            {
                // Very long numbers are read digit by digit.
                foreach (char c in whole) if (char.IsDigit(c)) sb.Append(Ones[c - '0']).Append(' ');
            }
            else
            {
                AppendNumber(sb, value);
            }

            if (!string.IsNullOrEmpty(fraction))
            {
                sb.Append(" point");
                foreach (char c in fraction) if (char.IsDigit(c)) sb.Append(' ').Append(Ones[c - '0']);
            }
            return sb.ToString().Trim();
        }

        static void AppendNumber(StringBuilder sb, long v)
        {
            if (v >= 1000000) { AppendNumber(sb, v / 1000000); sb.Append(" million "); v %= 1000000; if (v == 0) return; }
            if (v >= 1000) { AppendNumber(sb, v / 1000); sb.Append(" thousand "); v %= 1000; if (v == 0) return; }
            if (v >= 100) { sb.Append(Ones[v / 100]).Append(" hundred "); v %= 100; if (v == 0) return; }
            if (v >= 20)
            {
                sb.Append(Tens[v / 10]);
                if (v % 10 != 0) sb.Append(' ').Append(Ones[v % 10]);
            }
            else
            {
                sb.Append(Ones[v]);
            }
        }
    }
}

// Draws glowing eyes and a mouth on the bot's face screen.
// Unlit, so it works in the Built-in pipeline and URP, including single-pass instanced VR.
// The picture is projected along the mesh's local Z axis, so the mesh needs no special UVs.
Shader "MascotBot/Face"
{
    Properties
    {
        _ScreenColor ("Screen Color", Color) = (0.012, 0.014, 0.022, 1)
        [HDR] _EyeColor ("Eye Color", Color) = (1, 0.52, 0.08, 1)
        [HDR] _MouthColor ("Mouth Color", Color) = (1, 0.52, 0.08, 1)
        _Brightness ("Brightness", Range(0, 4)) = 1.4
        _Glow ("Glow", Range(0, 2)) = 0.7
        _Scanlines ("Scanlines", Range(0, 1)) = 0.3
        _ScanlineCount ("Scanline Count", Float) = 46
        _Gloss ("Glass Shine", Range(0, 1)) = 0.35

        // Driven by MascotFace. Defaults give a neutral face when no script is attached.
        [HideInInspector] _FaceRect ("Face Rect (center xy, -, 1/half height)", Vector) = (0, 0, 0, 10.16)
        [HideInInspector] _EyeL ("Eye L (center xy, half size zw)", Vector) = (-0.62, 0.16, 0.2, 0.33)
        [HideInInspector] _EyeR ("Eye R", Vector) = (0.62, 0.16, 0.2, 0.33)
        [HideInInspector] _LidL ("Lid L (upper, lower, slant, roundness)", Vector) = (0, 0, 0, 0.8)
        [HideInInspector] _LidR ("Lid R", Vector) = (0, 0, 0, 0.8)
        [HideInInspector] _Mouth ("Mouth (center xy, half size zw)", Vector) = (0, -0.5, 0.26, 0.03)
        [HideInInspector] _MouthFx ("Mouth Fx (smile, thickness, style, -)", Vector) = (0.35, 0.03, 0, 0)
    }

    SubShader
    {
        Tags { "RenderType" = "Opaque" "Queue" = "Geometry+1" }

        Pass
        {
            // Sits a hair in front of the head shell so the two never flicker.
            Offset -1, -1

            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_instancing
            #pragma multi_compile_fog
            #include "UnityCG.cginc"

            struct appdata
            {
                float4 vertex : POSITION;
                float3 normal : NORMAL;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
                float3 opos : TEXCOORD0;
                float3 wnormal : TEXCOORD1;
                float3 wview : TEXCOORD2;
                UNITY_FOG_COORDS(3)
                UNITY_VERTEX_OUTPUT_STEREO
            };

            fixed4 _ScreenColor;
            half4 _EyeColor, _MouthColor;
            half _Brightness, _Glow, _Scanlines, _ScanlineCount, _Gloss;
            float4 _FaceRect, _EyeL, _EyeR, _LidL, _LidR, _Mouth, _MouthFx;

            v2f vert (appdata v)
            {
                v2f o;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_INITIALIZE_OUTPUT(v2f, o);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                o.pos = UnityObjectToClipPos(v.vertex);
                o.opos = v.vertex.xyz;
                o.wnormal = UnityObjectToWorldNormal(v.normal);
                o.wview = WorldSpaceViewDir(v.vertex);
                UNITY_TRANSFER_FOG(o, o.pos);
                return o;
            }

            float sdRoundBox (float2 q, float2 h, float r)
            {
                float2 d = abs(q) - (h - r);
                return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
            }

            float hash11 (float n)
            {
                return frac(sin(n * 127.1) * 43758.5453);
            }

            // Signed distance to one eye, including eyelids.
            float eyeDist (float2 p, float4 e, float4 lid, float side)
            {
                float2 q = p - e.xy;
                float2 h = max(e.zw, 1e-4);
                float r = min(h.x, h.y) * saturate(lid.w);
                float d = sdRoundBox(q, h, r);

                float nx = q.x / h.x;
                // Upper lid comes down from the top; slant tilts it (positive = inner corner lower).
                float top = h.y - lid.x * 2.0 * h.y + lid.z * side * q.x;
                // Lower lid rises as an arc, which gives the smiling "^" eye.
                float bot = -h.y + lid.y * 2.0 * h.y * (1.0 - 0.55 * nx * nx);
                d = max(d, q.y - top);
                d = max(d, bot - q.y);
                return d;
            }

            float mouthDist (float2 p)
            {
                float2 q = p - _Mouth.xy;
                float w = max(_Mouth.z, 1e-4);
                float h = max(_Mouth.w, 1e-4);
                float nx = q.x / w;
                q.y -= _MouthFx.x * (nx * nx - 0.35) * w * 0.55;

                if (_MouthFx.z < 0.5)
                {
                    return sdRoundBox(q, float2(w, h), min(w, h));
                }

                // Equalizer bars.
                const float N = 9.0;
                float fx = (nx * 0.5 + 0.5) * N;
                // Clamping to the outermost bars keeps the distance continuous beyond the mouth's ends.
                float idx = clamp(floor(fx), 0.0, N - 1.0);
                float cell = q.x - ((idx + 0.5) / N * 2.0 - 1.0) * w;
                float env = 1.0 - 0.6 * pow(abs((idx + 0.5) / N * 2.0 - 1.0), 2.0);
                float tt = _Time.y * 14.0;
                float n = lerp(hash11(idx + floor(tt) * 17.0), hash11(idx + (floor(tt) + 1.0) * 17.0), frac(tt));
                float th = _MouthFx.y;
                float bh = max(th, h * env * (0.35 + 0.65 * n));
                float2 e = float2(abs(cell) - (w / N) * 0.62, abs(q.y) - bh);
                return length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
            }

            fixed4 frag (v2f i) : SV_Target
            {
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);

                float2 p = (i.opos.xy - _FaceRect.xy) * _FaceRect.w;
                float aa = length(fwidth(p)) * 0.75 + 1e-4;

                float dl = eyeDist(p, _EyeL, _LidL, -1.0);
                float dr = eyeDist(p, _EyeR, _LidR, 1.0);
                float de = min(dl, dr);
                float dm = mouthDist(p);

                float eye = 1.0 - smoothstep(-aa, aa, de);
                float mouth = 1.0 - smoothstep(-aa, aa, dm);
                float eyeGlow = exp(-max(de, 0.0) * 9.0) * _Glow * 0.45;
                float mouthGlow = exp(-max(dm, 0.0) * 16.0) * _Glow * 0.35;

                half3 lit = _EyeColor.rgb * (eye + eyeGlow * (1.0 - eye))
                          + _MouthColor.rgb * (mouth + mouthGlow * (1.0 - mouth));

                float scan = 1.0 - _Scanlines * 0.45 * (0.5 + 0.5 * sin(p.y * _ScanlineCount * 3.14159));
                lit *= scan * _Brightness;

                half3 col = _ScreenColor.rgb + lit;

                // A soft sheen at glancing angles so the visor reads as glass.
                float ndv = saturate(dot(normalize(i.wnormal), normalize(i.wview)));
                col += pow(1.0 - ndv, 3.0) * _Gloss * 0.25;

                UNITY_APPLY_FOG(i.fogCoord, col);
                return fixed4(col, 1);
            }
            ENDCG
        }
    }
    Fallback Off
}

// Additive flame for the thrusters. Works in the Built-in pipeline and URP, including VR.
// Expects a cone whose UV.y runs 0 at the nozzle to 1 at the tip.
Shader "MascotBot/Glow"
{
    Properties
    {
        [HDR] _Color ("Color", Color) = (1, 0.45, 0.05, 1)
        _CoreColor ("Core Color", Color) = (1, 0.95, 0.8, 1)
        _Intensity ("Intensity", Range(0, 8)) = 1.5
        _Flicker ("Flicker", Range(0, 1)) = 0.35
    }

    SubShader
    {
        Tags { "RenderType" = "Transparent" "Queue" = "Transparent" "IgnoreProjector" = "True" }

        Pass
        {
            Blend One One
            ZWrite Off
            Cull Off

            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_instancing
            #include "UnityCG.cginc"

            struct appdata
            {
                float4 vertex : POSITION;
                float3 normal : NORMAL;
                float2 uv : TEXCOORD0;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
                float2 uv : TEXCOORD0;
                float rim : TEXCOORD1;
                UNITY_VERTEX_OUTPUT_STEREO
            };

            half4 _Color, _CoreColor;
            half _Intensity, _Flicker;

            v2f vert (appdata v)
            {
                v2f o;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_INITIALIZE_OUTPUT(v2f, o);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);

                float3 p = v.vertex.xyz;
                float wob = sin(_Time.y * 31.0 + p.z * 40.0) * 0.012 * v.uv.y * _Flicker;
                p.xy += wob;

                o.pos = UnityObjectToClipPos(float4(p, 1));
                o.uv = v.uv;
                float3 n = normalize(UnityObjectToWorldNormal(v.normal));
                float3 vd = normalize(WorldSpaceViewDir(float4(p, 1)));
                o.rim = abs(dot(n, vd));
                return o;
            }

            fixed4 frag (v2f i) : SV_Target
            {
                float fade = pow(saturate(1.0 - i.uv.y), 1.6);
                float body = smoothstep(0.0, 0.9, i.rim);
                float flick = 1.0 - _Flicker * 0.5 * (0.5 + 0.5 * sin(_Time.y * 47.0 + i.uv.y * 9.0));
                half3 col = lerp(_Color.rgb, _CoreColor.rgb, fade * fade * body * 0.7);
                return fixed4(col * fade * body * flick * _Intensity, 1);
            }
            ENDCG
        }
    }
    Fallback Off
}

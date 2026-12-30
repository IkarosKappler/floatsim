/**
 * Close-up detail for the sea floor: a tiling sand texture and a ripple normal map,
 * blended over the (Perlin generated) base color and faded out with the distance.
 *
 * The texture is projected from above (world x/z), so it needs no UVs and is seamless
 * across terrain tiles. The normal map is lit with a fixed light direction (the sea floor
 * material has no lights); only the brightness *relative* to the flat terrain is used, so
 * the base texture's own height shading is kept.
 *
 * On top of that, a depth gradient darkens the valleys and brightens the elevations
 * (needs the terrain's world y range, see SeabedDetailTextures.setHeightRange).
 *
 * Requires `varying vec3 vposition` (world position) to be declared before this code.
 *
 * The distance to the camera is computed in the vertex shader from the view space position:
 * three.js does not set the `cameraPosition` uniform for a MeshBasicMaterial.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-30
 * @modified 2026-12-30 Added the depth gradient.
 * @version 1.1.0
 */

const vertex_pars = /* glsl */ `
        varying vec3 vWorldNormal;
        varying float vCameraDistance;
`;

const vertex = /* glsl */ `
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vCameraDistance = length((modelViewMatrix * vec4(position, 1.0)).xyz);
`;

const fragment_pars = /* glsl */ `
        uniform sampler2D u_detail_color;
        uniform sampler2D u_detail_normal;
        // 0 until the textures are loaded, then 1
        uniform float u_detail_ready;
        // World units per texture repeat
        uniform float u_detail_scale;
        // How much the sand texture tints the base color [0..1]
        uniform float u_detail_color_amount;
        // Strength of the ripple normals
        uniform float u_detail_normal_strength;
        // The detail fades out between these distances from the camera
        uniform float u_detail_fade_near;
        uniform float u_detail_fade_far;
        // Direction towards the light (normalized)
        uniform vec3 u_detail_light_dir;
        // Average color of the sand texture (the tint is relative to it)
        uniform vec3 u_detail_mean_color;
        // Depth gradient: dark in the valleys, bright on the elevations. The world y range of
        // the terrain (the gradient is off while min >= max) and the brightness factors at its ends.
        uniform float u_detail_height_min;
        uniform float u_detail_height_max;
        uniform float u_detail_height_dark;
        uniform float u_detail_height_light;

        varying vec3 vWorldNormal;
        varying float vCameraDistance;

        // The ripple normal in world space. The texture is projected from above:
        // tangent = +x, bitangent = -z (uv.y = -z), so (T, B, N) is right-handed.
        vec3 seabedRippleNormal(vec2 uv, vec3 n) {
            vec3 t = texture2D(u_detail_normal, uv).xyz * 2.0 - 1.0;
            t.xy *= u_detail_normal_strength;
            return normalize(n * t.z + vec3(1.0, 0.0, 0.0) * t.x + vec3(0.0, 0.0, -1.0) * t.y);
        }

        // Brightness factor by the depth (world y) of the sea floor.
        float seabedHeightShade() {
            float range = u_detail_height_max - u_detail_height_min;
            if (range <= 0.0) {
                return 1.0;
            }
            float t = clamp((vposition.y - u_detail_height_min) / range, 0.0, 1.0);
            return mix(u_detail_height_dark, u_detail_height_light, t);
        }

        vec3 applySeabedDetail(vec3 color) {
            // The depth gradient applies at any distance (no visible change when coming closer)
            vec3 baseColor = color * seabedHeightShade();
            float fade = (1.0 - smoothstep(u_detail_fade_near, u_detail_fade_far, vCameraDistance)) * u_detail_ready;
            if (fade <= 0.0) {
                return baseColor;
            }
            vec3 n = normalize(vWorldNormal);
            vec2 uv = vec2(vposition.x, -vposition.z) / u_detail_scale;
            // A second, rotated and larger sample of the color breaks up the visible tiling
            vec2 uvLarge = mat2(0.8, -0.6, 0.6, 0.8) * uv * 0.37 + vec2(0.31, 0.57);
            vec3 sand = mix(texture2D(u_detail_color, uv).rgb, texture2D(u_detail_color, uvLarge).rgb, 0.35);
            vec3 tint = mix(vec3(1.0), sand / max(u_detail_mean_color, vec3(0.01)), u_detail_color_amount);

            // Ripple lighting relative to the flat terrain
            vec3 rippleNormal = seabedRippleNormal(uv, n);
            float lit = max(dot(rippleNormal, u_detail_light_dir), 0.0);
            float flatLit = max(dot(n, u_detail_light_dir), 0.1);
            float shade = clamp(lit / flatLit, 0.4, 1.6);

            return mix(baseColor, baseColor * tint * shade, fade);
        }
`;

export const Seabed_Detail_Shader = {
  vertex_pars,
  vertex,
  fragment_pars
};

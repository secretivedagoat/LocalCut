// GLSL ES 3.00 shaders for the WebGL2 compositor.

export const VERTEX_SHADER = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

export const LAYER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uPos;
uniform float uAngle;
uniform float uScale;
uniform vec2 uBase;
uniform vec2 uAnchor;
uniform vec2 uFlip;
uniform vec4 uCrop;          // left, right, top, bottom (0..1)
uniform float uOpacity;
uniform float uIsText;
uniform vec3 uKey;
uniform float uTolerance;
uniform float uSpill;
uniform float uGrade[9];     // exposure, contrast, saturation, temperature, tint, highlights, shadows, vignette, blur
uniform int uEffects[4];
uniform float uEffectAmt[4];
uniform float uTime;
uniform vec3 uFlash;
uniform float uFlashAmt;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 texAt(vec2 uv) { return texture(uTex, clamp(uv, vec2(0.001), vec2(0.999))).rgb; }
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

vec3 screenBlend(vec3 a, vec3 b) { return 1.0 - (1.0 - a) * (1.0 - b); }

vec3 applyFx(vec3 col, vec2 uv, int id, float amt) {
  vec3 outc = col;
  vec2 texel = 1.0 / max(uRes, vec2(1.0));

  if (id == 1) { // Monochrome Noir
    float l = luma(outc);
    l = smoothstep(0.03, 0.97, l);
    l = (l - 0.5) * 1.42 + 0.5;
    float vig = smoothstep(0.95, 0.25, length(uv - 0.5));
    outc = mix(outc, vec3(l) * mix(0.72, 1.0, vig), amt);
  } else if (id == 2) { // Teal & Orange
    float l = luma(outc);
    vec3 sh = vec3(-0.055, 0.02, 0.07);
    vec3 hi = vec3(0.09, 0.025, -0.07);
    vec3 g = outc + mix(sh, hi, smoothstep(0.18, 0.82, l));
    g = (g - 0.5) * 1.12 + 0.5;
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 3) { // Kodak Warm
    vec3 g = outc * vec3(1.08, 1.01, 0.9) + vec3(0.025, 0.018, 0.0);
    g = mix(vec3(luma(g)), g, 1.08);
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 4) { // Fuji Cool
    vec3 g = outc * vec3(0.94, 1.01, 1.08) + vec3(0.0, 0.012, 0.028);
    g = mix(vec3(luma(g)), g, 0.86);
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 5) { // Bleach Bypass
    vec3 g = mix(vec3(luma(outc)), outc, 0.48);
    g = (g - 0.5) * 1.35 + 0.5;
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 6) { // Cinematic LUT
    float l = luma(outc);
    vec3 g = outc + vec3(-0.02, 0.012, 0.04) * (1.0 - l) + vec3(0.035, 0.018, -0.025) * l;
    g = (g - 0.5) * 1.1 + 0.5;
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 7) { // Day for Night
    float l = luma(outc);
    vec3 g = outc * vec3(0.38, 0.5, 0.82) + vec3(0.0, 0.015, 0.06);
    g *= mix(0.8, 1.05, smoothstep(0.25, 0.85, l));
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 8) { // Sepia
    float l = luma(outc);
    vec3 g = vec3(l * 1.07, l * 0.92 + 0.02, l * 0.72);
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 9) { // Cross Process
    vec3 g = vec3(smoothstep(0.02, 0.95, outc.r * 1.12 + 0.03), smoothstep(0.02, 0.95, outc.g * 0.92), smoothstep(0.0, 1.0, outc.b * 1.22 + 0.06));
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 10) { // Monochrome
    outc = mix(outc, vec3(luma(outc)), amt);
  } else if (id == 11) { // Gaussian Blur
    vec3 acc = vec3(0.0);
    float radius = 0.02 * amt;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5235988;
      float r = radius * (0.45 + 0.55 * float(i % 3) / 2.0);
      acc += texAt(uv + vec2(cos(a), sin(a)) * r * vec2(1.0, uRes.x / uRes.y));
    }
    outc = mix(outc, acc / 12.0, 0.92);
  } else if (id == 12) { // Radial Blur
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 9; i++) {
      vec2 p = (uv - 0.5) * (1.0 - float(i) * 0.012 * amt) + 0.5;
      acc += texAt(p);
    }
    outc = mix(outc, acc / 9.0, 0.9);
  } else if (id == 13) { // Directional Blur
    vec3 acc = vec3(0.0);
    for (int i = -4; i <= 4; i++) acc += texAt(uv + vec2(float(i) * 0.008 * amt, 0.0));
    outc = mix(outc, acc / 9.0, 0.92);
  } else if (id == 14) { // Tilt Shift
    float band = smoothstep(0.12, 0.4, abs(uv.y - 0.5));
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      acc += texAt(uv + vec2(cos(a), sin(a)) * 0.022 * amt * band);
    }
    outc = mix(outc, acc / 8.0, 0.92);
  } else if (id == 15) { // Bokeh
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 14; i++) {
      float a = float(i) * 0.448799;
      float r = (0.012 + 0.014 * float(i % 4) / 3.0) * amt;
      acc += texAt(uv + vec2(cos(a), sin(a)) * r);
    }
    acc /= 14.0;
    vec3 bright = max(acc - 0.62, 0.0) * 2.0;
    outc = clamp(acc + bright * vec3(1.0, 0.86, 0.66), 0.0, 1.0);
  } else if (id == 16) { // Sharpen
    vec3 n = texAt(uv + vec2(0.003, 0.0)) + texAt(uv - vec2(0.003, 0.0)) + texAt(uv + vec2(0.0, 0.003)) + texAt(uv - vec2(0.0, 0.003));
    outc = clamp(outc + (outc - n * 0.25) * (1.0 + amt * 2.2), 0.0, 1.0);
  } else if (id == 17) { // Vignette
    float d = length((uv - 0.5) * vec2(1.15, 1.0));
    outc = mix(outc, outc * smoothstep(0.82, 0.25, d), amt);
  } else if (id == 18) { // Prism Blur
    vec2 dir = normalize(uv - 0.5 + vec2(0.0001));
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 6; i++) acc += texAt(uv + dir * float(i) * 0.006 * amt);
    vec3 base = acc / 6.0;
    outc = vec3(texAt(uv + dir * 0.014 * amt).r, base.g, texAt(uv - dir * 0.014 * amt).b);
  } else if (id == 19) { // Anamorphic Blur
    vec3 acc = vec3(0.0);
    for (int i = -8; i <= 8; i++) acc += texAt(uv + vec2(float(i) * 0.006 * amt, 0.0));
    outc = acc / 17.0;
  } else if (id == 20) { // Defocus
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 1.1;
      acc += texAt(uv + vec2(cos(a), sin(a)) * 0.016 * amt);
    }
    acc /= 12.0;
    outc = mix(outc, screenBlend(acc, acc * 1.15), 0.78);
  } else if (id == 21) { // VHS
    float line = floor(uv.y * 170.0);
    float wobble = sin(uv.y * 65.0 + uTime * 7.0) * 0.0035 * amt + (hash21(vec2(line, floor(uTime * 9.0))) - 0.5) * 0.004 * amt;
    vec2 u2 = vec2(uv.x + wobble, uv.y);
    float n = (hash21(uv * vec2(900.0, 500.0) + fract(uTime) * 13.0) - 0.5) * 0.16 * amt;
    vec3 base = vec3(texAt(u2 + vec2(0.007 * amt, 0.0)).r, texAt(u2).g, texAt(u2 - vec2(0.007 * amt, 0.0)).b);
    base += n;
    base *= 0.9 + 0.1 * sin(uv.y * 820.0);
    base = mix(vec3(luma(base)), base, 1.15);
    outc = mix(outc, clamp(base, 0.0, 1.0), amt);
  } else if (id == 22) { // CRT Scanlines
    vec2 c = uv - 0.5;
    c *= 1.0 + dot(c, c) * 0.12 * amt;
    vec2 u2 = c + 0.5;
    float scan = 0.82 + 0.18 * sin(u2.y * 1050.0);
    vec3 base = vec3(texAt(u2 + vec2(0.003 * amt, 0.0)).r, texAt(u2).g, texAt(u2 - vec2(0.003 * amt, 0.0)).b) * scan;
    base *= 1.0 - smoothstep(0.46, 0.78, length(c)) * 0.55;
    outc = mix(outc, clamp(base, 0.0, 1.0), amt);
  } else if (id == 23) { // Halftone
    vec2 cells = uv * vec2(uRes.x / uRes.y, 1.0) * 58.0;
    vec2 f = fract(cells) - 0.5;
    float l = luma(outc);
    float radius = sqrt(clamp(1.0 - l, 0.0, 1.0)) * 0.62;
    float dotMask = 1.0 - smoothstep(radius - 0.08, radius + 0.08, length(f));
    vec3 paper = vec3(0.97, 0.95, 0.9);
    vec3 ink = mix(vec3(0.04), col, 0.35);
    float grad = clamp(1.0 - length((uv - 0.5) * vec2(1.1, 1.0)), 0.0, 1.0);
    vec3 print = mix(paper, ink, dotMask) * (0.72 + 0.28 * grad);
    outc = mix(outc, print, amt);
  } else if (id == 24) { // Pixelate
    vec2 cells = vec2(240.0, 135.0) / max(1.0, 12.0 * amt);
    vec2 u2 = (floor(uv * cells) + 0.5) / cells;
    outc = texAt(u2);
  } else if (id == 25) { // Duotone
    float l = smoothstep(0.06, 0.94, luma(outc));
    vec3 g = mix(vec3(0.05, 0.08, 0.34), vec3(0.98, 0.5, 0.72), l);
    outc = mix(outc, g, amt);
  } else if (id == 26) { // Glitch
    float band = floor(uv.y * 26.0);
    float h = hash21(vec2(band, floor(uTime * 11.0)));
    float shift = step(0.58, h) * (h - 0.5) * 0.2 * amt;
    vec2 u2 = vec2(uv.x + shift, uv.y);
    vec3 g = vec3(texAt(u2 + vec2(0.012 * amt, 0.0)).r, texAt(u2).g, texAt(u2 - vec2(0.012 * amt, 0.0)).b);
    if (h > 0.93) g = 1.0 - g;
    outc = mix(outc, g, amt);
  } else if (id == 27) { // Dither
    float pat = hash21(floor(uv * vec2(640.0, 360.0)));
    float levels = 5.0;
    vec3 g = floor((outc + (pat - 0.5) * 0.6 * amt) * levels + 0.5) / levels;
    outc = clamp(g, 0.0, 1.0);
  } else if (id == 28) { // Posterize
    float levels = mix(10.0, 3.0, amt);
    outc = floor(outc * levels + 0.5) / levels;
  } else if (id == 29) { // Negative
    outc = mix(outc, 1.0 - outc, amt);
  } else if (id == 30) { // Lomo
    float d = length(uv - 0.5);
    vec3 g = outc * vec3(1.08, 1.0, 0.94);
    g = mix(vec3(luma(g)), g, 1.38);
    g = (g - 0.5) * 1.28 + 0.5;
    g *= smoothstep(0.86, 0.24, d);
    outc = mix(outc, clamp(g, 0.0, 1.0), amt);
  } else if (id == 31) { // Bloom
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5235988;
      acc += texAt(uv + vec2(cos(a), sin(a)) * 0.028 * (0.5 + float(i % 2) * 0.6));
    }
    acc /= 12.0;
    vec3 bright = max(acc - 0.62, 0.0);
    outc = clamp(outc + bright * 1.9 * amt, 0.0, 1.0);
  } else if (id == 32) { // Anamorphic Flare
    vec3 streak = vec3(0.0);
    for (int i = -8; i <= 8; i++) {
      vec3 s = texAt(uv + vec2(float(i) * 0.026, 0.0));
      streak += max(s - 0.74, 0.0) * (1.0 - abs(float(i)) / 10.0);
    }
    outc = clamp(outc + streak * vec3(0.25, 0.56, 1.5) * 0.55 * amt, 0.0, 1.0);
  } else if (id == 33) { // Prism
    vec2 d = uv - 0.5;
    vec3 g = vec3(texAt(uv + d * 0.022 * amt).r, texAt(uv).g, texAt(uv - d * 0.022 * amt).b);
    g = clamp(g + vec3(0.06, 0.0, 0.07) * abs(d.x) * amt, 0.0, 1.0);
    outc = mix(outc, g, amt);
  } else if (id == 34) { // Chromatic Aberration
    vec2 d = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
    float r2 = dot(d, d);
    vec2 off = d * r2 * 0.028 * amt;
    outc = vec3(texAt(uv + off).r, col.g, texAt(uv - off).b);
  } else if (id == 35) { // Film Grain
    float t = floor(uTime * 24.0);
    float n = hash21(uv * uRes + vec2(t * 17.3, t * 9.1)) - 0.5;
    float grain = n * 0.24 * amt;
    float l = luma(outc);
    outc = clamp(outc + grain * (1.0 - smoothstep(0.55, 1.0, l) * 0.55), 0.0, 1.0);
  } else if (id == 36) { // Light Leak
    float left = smoothstep(0.42, 0.0, uv.x);
    float right = smoothstep(0.68, 1.0, uv.x);
    vec3 leak = vec3(1.0, 0.42, 0.12) * left * 0.9 + vec3(1.0, 0.72, 0.3) * right * 0.55;
    leak *= (0.5 + 0.5 * sin(uv.y * 3.14159)) * amt;
    outc = clamp(screenBlend(outc, leak), 0.0, 1.0);
  } else if (id == 37) { // Lens Flare
    vec2 d = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
    float dist = length(d);
    float core = exp(-dist * dist * 55.0);
    float halo = smoothstep(0.05, 0.0, abs(dist - 0.33)) * 0.35;
    float ghost = smoothstep(0.06, 0.0, length(d + vec2(0.26, 0.17))) * 0.22 + smoothstep(0.04, 0.0, length(d - vec2(0.33, 0.12))) * 0.18;
    vec3 flare = vec3(1.0, 0.8, 0.5) * core + vec3(0.8, 0.55, 1.0) * (halo + ghost);
    outc = clamp(screenBlend(outc, flare * amt), 0.0, 1.0);
  } else if (id == 38) { // Dream Glow
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.7;
      acc += texAt(uv + vec2(cos(a), sin(a)) * 0.038 * (0.6 + float(i % 3) * 0.35));
    }
    acc /= 12.0;
    vec3 glow = screenBlend(acc, acc * vec3(1.08, 0.92, 1.12));
    outc = clamp(screenBlend(outc, glow * 0.55 * amt), 0.0, 1.0);
  } else if (id == 39) { // Halation
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 10; i++) {
      float a = float(i) * 0.6283185;
      acc += max(texAt(uv + vec2(cos(a), sin(a)) * 0.016) - 0.6, 0.0);
    }
    acc /= 10.0;
    outc = clamp(outc + acc * vec3(1.8, 0.5, 0.18) * 1.5 * amt, 0.0, 1.0);
  } else if (id == 40) { // Starburst
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      for (int j = 1; j <= 4; j++) {
        vec3 s = texAt(uv + vec2(cos(a), sin(a)) * float(j) * 0.014);
        acc += max(s - 0.72, 0.0) * (1.0 - float(j) / 6.0);
      }
    }
    outc = clamp(outc + acc * vec3(1.0, 0.93, 0.78) * 0.4 * amt, 0.0, 1.0);
  }
  return clamp(outc, 0.0, 1.0);
}

void main() {
  // Screen-space coordinates with origin at the center, +y down.
  vec2 q = vec2(vUv.x * 2.0 - 1.0, 1.0 - vUv.y * 2.0);
  vec2 p = q - uPos;
  float c = cos(-uAngle);
  float s = sin(-uAngle);
  p = mat2(c, -s, s, c) * p;
  vec2 local = p / max(uScale, 0.001) + uAnchor;
  local *= uFlip;
  vec2 src = vec2(0.5 + local.x * uBase.x * 0.5, 0.5 - local.y * uBase.y * 0.5);

  vec2 cropMin = vec2(uCrop.x, uCrop.z);
  vec2 cropMax = vec2(1.0 - uCrop.y, 1.0 - uCrop.w);
  vec2 cropSize = max(cropMax - cropMin, vec2(0.001));
  vec2 srcUV = cropMin + src * cropSize;

  bool inside = all(greaterThanEqual(src, vec2(0.0))) && all(lessThanEqual(src, vec2(1.0)));
  vec4 base = texture(uTex, clamp(srcUV, vec2(0.001), vec2(0.999)));
  if (!inside) base = vec4(0.0);

  // Chroma key with spill suppression.
  float alpha = base.a;
  if (uTolerance > 0.0001) {
    vec3 kc = uKey;
    vec3 pc = base.rgb;
    // Normalize brightness difference so shadows/highlights of the screen key still match.
    float ky = max(luma(kc), 0.05);
    float py = max(luma(pc), 0.05);
    vec3 chromaDelta = pc / py - kc / ky;
    float dist = length(chromaDelta);
    float edge = smoothstep(uTolerance * 0.75, uTolerance * 1.35 + 0.04, dist);
    alpha *= edge;
    // Spill suppression: pull the dominant key channel back toward the other two.
    if (kc.g > kc.r && kc.g > kc.b) {
      float excess = max(0.0, pc.g - max(pc.r, pc.b));
      base.rgb -= vec3(0.0, excess * uSpill, 0.0);
    } else if (kc.b > kc.r && kc.b > kc.g) {
      float excess = max(0.0, pc.b - max(pc.r, pc.g));
      base.rgb -= vec3(0.0, 0.0, excess * uSpill);
    } else if (kc.r > kc.g && kc.r > kc.b) {
      float excess = max(0.0, pc.r - max(pc.g, pc.b));
      base.rgb -= vec3(excess * uSpill, 0.0, 0.0);
    }
  }

  vec3 col = clamp(base.rgb, 0.0, 1.0);

  // Grade blur.
  if (uGrade[8] > 0.001) {
    float rad = uGrade[8] * 0.018;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      acc += texAt(srcUV + vec2(cos(a), sin(a)) * rad);
    }
    col = mix(col, acc / 8.0, uIsText > 0.5 ? 0.0 : 1.0);
  }

  // Color grade.
  col *= pow(2.0, uGrade[0] * 1.6);
  float contrast = 1.0 + uGrade[1] * 1.15;
  col = (col - 0.5) * contrast + 0.5;
  float luminance = luma(col);
  col = mix(vec3(luminance), col, 1.0 + uGrade[2]);
  col.r += uGrade[3] * 0.14;
  col.b -= uGrade[3] * 0.14;
  col.g += uGrade[4] * 0.12;
  col.r -= uGrade[4] * 0.035;
  col.b -= uGrade[4] * 0.035;
  col += uGrade[5] * 0.22 * smoothstep(0.45, 1.0, luminance);
  col += uGrade[6] * 0.24 * (1.0 - smoothstep(0.0, 0.5, luminance));
  col = clamp(col, 0.0, 1.0);

  if (uGrade[7] > 0.001) {
    vec2 d = vec2(vUv.x, vUv.y) - 0.5;
    float vig = smoothstep(0.28, 0.82, length(d * vec2(1.0, 0.92)) * 1.25);
    col *= 1.0 - vig * uGrade[7];
  }

  // Stacked shader effects.
  for (int i = 0; i < 4; i++) {
    int id = uEffects[i];
    float amt = clamp(uEffectAmt[i], 0.0, 1.0);
    if (id > 0 && amt > 0.001) col = applyFx(col, srcUV, id, amt);
  }

  // Colored flash overlay (used by flash/strobe motion presets).
  col = mix(col, uFlash, clamp(uFlashAmt, 0.0, 1.0));

  float finalAlpha = clamp(alpha * uOpacity, 0.0, 1.0);
  outColor = vec4(col, finalAlpha);
}`;

export const COMPOSITE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uBg;
uniform sampler2D uLayer;
uniform int uMode;
void main() {
  vec4 bg = texture(uBg, vUv);
  vec4 l = texture(uLayer, vUv);
  vec3 b = bg.rgb;
  vec3 s = l.rgb;
  vec3 blended = s;
  if (uMode == 1) blended = b * s;
  else if (uMode == 2) blended = 1.0 - (1.0 - b) * (1.0 - s);
  else if (uMode == 3) blended = mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b));
  else if (uMode == 4) blended = b + s;
  vec3 rgb = mix(b, clamp(blended, 0.0, 1.0), l.a);
  float alpha = bg.a + l.a * (1.0 - bg.a);
  outColor = vec4(rgb, alpha);
}`;

export const PRESENT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uScale;
uniform vec3 uBackground;
uniform float uChecker;
void main() {
  vec2 uv = (vUv - 0.5) * uScale + 0.5;
  vec4 c = vec4(0.0);
  if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) c = texture(uTex, uv);
  vec3 bg = uBackground;
  if (uChecker > 0.5) {
    vec2 cell = floor(uv * vec2(28.0, 16.0));
    bg = mix(vec3(0.12, 0.12, 0.16), vec3(0.16, 0.16, 0.21), mod(cell.x + cell.y, 2.0));
  }
  outColor = vec4(mix(bg, c.rgb, c.a), 1.0);
}`;

export const TRANSITION_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uA;
uniform sampler2D uB;
uniform int uType;
uniform float uProgress;
uniform float uAspect;

float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
vec3 sampleA(vec2 uv) { return texture(uA, clamp(uv, vec2(0.0), vec2(1.0))).rgb; }
vec3 sampleB(vec2 uv) { return texture(uB, clamp(uv, vec2(0.0), vec2(1.0))).rgb; }

void main() {
  vec2 uv = vUv;
  float p = clamp(uProgress, 0.0, 1.0);
  float sp = sin(p * 3.14159265);
  vec3 A = sampleA(uv);
  vec3 B = sampleB(uv);
  vec3 outc = mix(A, B, p);

  if (uType == 1) { // dip to black
    outc = p < 0.5 ? mix(A, vec3(0.0), p * 2.0) : mix(vec3(0.0), B, (p - 0.5) * 2.0);
  } else if (uType == 2) { // dip to white
    outc = p < 0.5 ? mix(A, vec3(1.0), p * 2.0) : mix(vec3(1.0), B, (p - 0.5) * 2.0);
  } else if (uType == 3) { // additive
    outc = clamp(A * (1.0 - p) + B * p + vec3(sp * 0.72), 0.0, 1.0);
  } else if (uType == 4) { // film burn
    vec3 burn = vec3(1.0, 0.42, 0.08) * pow(sp, 2.2) * (0.55 + 0.45 * sampleA(vec2(uv.x * 0.5 + 0.5, uv.y)).r);
    vec3 m = mix(A, B, smoothstep(0.2, 0.8, p));
    outc = clamp(screenBurn(m, burn), 0.0, 1.0);
  } else if (uType == 5) { // light leak
    vec3 leak = vec3(1.0, 0.65, 0.3) * sp * smoothstep(0.7, 0.0, abs(uv.x - 0.5 + sin(p * 6.0) * 0.25));
    outc = clamp(mix(A, B, p) + leak, 0.0, 1.0);
  } else if (uType == 6) { // blur dissolve
    vec3 ab = vec3(0.0);
    vec3 bb = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      vec2 off = vec2(cos(a), sin(a)) * 0.028 * sp;
      ab += sampleA(uv + off);
      bb += sampleB(uv + off);
    }
    outc = mix(A, B, p) * (1.0 - sp * 0.5) + (ab + bb) * sp * 0.0625;
  } else if (uType == 7) { // flash
    outc = clamp(mix(A, B, smoothstep(0.35, 0.65, p)) + vec3(pow(sp, 4.0)), 0.0, 1.0);
  } else if (uType == 8) { // gradient
    float g = smoothstep(p * 1.6 - 0.3, p * 1.6, 1.0 - (uv.x * 0.6 + (1.0 - uv.y) * 0.4));
    outc = mix(A, B, g);
  } else if (uType == 9) { // soft dip
    outc = mix(A, B, smoothstep(0.0, 1.0, p));
    outc = mix(outc, outc * 0.82 + 0.06, sin(p * 3.14159));
  } else if (uType == 10) { // slide left: B enters from the right
    vec2 uB = vec2(uv.x - (1.0 - p), uv.y);
    outc = (uB.x >= 0.0 && uB.x <= 1.0) ? sampleB(uB) : A;
  } else if (uType == 11) { // slide right
    vec2 uB = vec2(uv.x + (1.0 - p), uv.y);
    outc = (uB.x >= 0.0 && uB.x <= 1.0) ? sampleB(uB) : A;
  } else if (uType == 12) { // slide up
    vec2 uB = vec2(uv.x, uv.y - (1.0 - p));
    outc = (uB.y >= 0.0 && uB.y <= 1.0) ? sampleB(uB) : A;
  } else if (uType == 13) { // slide down
    vec2 uB = vec2(uv.x, uv.y + (1.0 - p));
    outc = (uB.y >= 0.0 && uB.y <= 1.0) ? sampleB(uB) : A;
  } else if (uType == 14) { // push left
    vec2 uB = vec2(uv.x - (1.0 - p), uv.y);
    vec2 uA = vec2(uv.x + p, uv.y);
    outc = uB.x >= 0.0 ? sampleB(uB) : (uA.x <= 1.0 ? sampleA(uA) : vec3(0.0));
  } else if (uType == 15) { // push right
    vec2 uB = vec2(uv.x + (1.0 - p), uv.y);
    vec2 uA = vec2(uv.x - p, uv.y);
    outc = uB.x <= 1.0 ? sampleB(uB) : (uA.x >= 0.0 ? sampleA(uA) : vec3(0.0));
  } else if (uType == 16) { // push up
    vec2 uB = vec2(uv.x, uv.y - (1.0 - p));
    vec2 uA = vec2(uv.x, uv.y + p);
    outc = uB.y >= 0.0 ? sampleB(uB) : (uA.y <= 1.0 ? sampleA(uA) : vec3(0.0));
  } else if (uType == 17) { // push down
    vec2 uB = vec2(uv.x, uv.y + (1.0 - p));
    vec2 uA = vec2(uv.x, uv.y - p);
    outc = uB.y <= 1.0 ? sampleB(uB) : (uA.y >= 0.0 ? sampleA(uA) : vec3(0.0));
  } else if (uType == 18) { // cover left
    vec2 uB = vec2(uv.x - (1.0 - p), uv.y);
    outc = (uB.x >= 0.0 && uB.x <= 1.0) ? sampleB(uB) : A;
  } else if (uType == 19) { // reveal right
    vec2 uA = vec2(uv.x + p, uv.y);
    outc = (uA.x >= 0.0 && uA.x <= 1.0) ? sampleA(uA) : B;
  } else if (uType == 20) { // wipe left
    outc = uv.x > 1.0 - p ? B : A;
  } else if (uType == 21) { // wipe right
    outc = uv.x < p ? B : A;
  } else if (uType == 22) { // wipe up
    outc = uv.y > 1.0 - p ? B : A;
  } else if (uType == 23) { // wipe down
    outc = uv.y < p ? B : A;
  } else if (uType == 24) { // circle iris
    float d = length((uv - 0.5) * vec2(uAspect, 1.0));
    outc = d < p * 0.78 ? B : A;
  } else if (uType == 25) { // diamond iris
    float d = abs((uv.x - 0.5) * uAspect) + abs(uv.y - 0.5);
    outc = d < p * 0.95 ? B : A;
  } else if (uType == 26) { // clock wipe
    float ang = atan(uv.y - 0.5, uv.x - 0.5) / 6.2831853 + 0.5;
    outc = ang < p ? B : A;
  } else if (uType == 27) { // barn door
    outc = abs(uv.x - 0.5) < p * 0.5 ? B : A;
  } else if (uType == 28) { // venetian blinds
    outc = fract(uv.y * 9.0) < p ? B : A;
  } else if (uType == 29) { // diagonal wipe
    outc = (uv.x + uv.y) * 0.5 < p ? B : A;
  } else if (uType == 30 || uType == 31) { // whip pan left / right
    vec3 acc = vec3(0.0);
    if (uType == 30) {
      for (int i = -4; i <= 4; i++) acc += sampleB(vec2(uv.x - (1.0 - p) + float(i) * 0.018 * sp, uv.y));
      outc = mix(A, acc / 9.0, smoothstep(0.0, 0.35, uv.x - (1.0 - p)));
    } else {
      for (int i = -4; i <= 4; i++) acc += sampleB(vec2(uv.x + (1.0 - p) + float(i) * 0.018 * sp, uv.y));
      outc = mix(A, acc / 9.0, smoothstep(0.0, 0.35, 1.0 - uv.x - (1.0 - p)));
    }
    outc += vec3(0.06) * sp;
  } else if (uType == 32 || uType == 33) { // zoom blur in / out
    vec2 dirv = uv - 0.5;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 9; i++) {
      float k = 1.0 - float(i) * 0.035 * sp * (uType == 32 ? 1.0 : -1.0);
      acc += mix(sampleA(dirv * k + 0.5), sampleB(dirv * k + 0.5), p);
    }
    outc = acc / 9.0;
  } else if (uType == 34) { // spin
    vec2 c = uv - 0.5;
    float ang = p * 3.14159265;
    c = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * c;
    float zoom = mix(1.0, 1.28, sin(p * 3.14159));
    vec2 suv = c / zoom + 0.5;
    outc = mix(sampleA(uv), sampleB(suv), smoothstep(0.3, 0.7, p));
  } else if (uType == 35) { // spiral
    vec2 c = uv - 0.5;
    float r = length(c);
    float ang = p * 6.2831853 * 0.45 * (1.0 - r * 0.8);
    c = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * c;
    vec2 suv = c * (1.0 - 0.25 * sp) + 0.5;
    outc = mix(sampleA(uv), sampleB(suv), smoothstep(0.35, 0.65, p));
  } else if (uType == 36) { // glitch cut
    float band = floor(uv.y * 28.0);
    float t = floor(p * 14.0);
    float h = hash21(vec2(band, t));
    float shift = (step(0.55, h) * (h - 0.5)) * 0.22 * sp;
    vec2 u2 = vec2(uv.x + shift, uv.y);
    outc = vec3(mix(sampleA(u2 + vec2(0.02 * sp, 0.0)).r, sampleB(u2 + vec2(0.02 * sp, 0.0)).r, p), mix(sampleA(u2).g, sampleB(u2).g, p), mix(sampleA(u2 - vec2(0.02 * sp, 0.0)).b, sampleB(u2 - vec2(0.02 * sp, 0.0)).b, p));
  } else if (uType == 37) { // rgb split
    vec2 d = (uv - 0.5) * 0.045 * sp;
    outc = vec3(mix(sampleA(uv + d).r, sampleB(uv + d).r, p), mix(sampleA(uv).g, sampleB(uv).g, p), mix(sampleA(uv - d).b, sampleB(uv - d).b, p));
  } else if (uType == 38) { // bounce zoom
    float z = 1.0 - 0.22 * sp;
    vec2 uA = (uv - 0.5) / z + 0.5;
    float zB = 1.0 + 0.28 * (1.0 - p);
    vec2 uB = (uv - 0.5) / zB + 0.5;
    outc = mix(sampleA(uA), sampleB(uB), smoothstep(0.35, 0.65, p));
  } else if (uType == 39) { // liquid warp
    vec2 w = vec2(sin(uv.y * 14.0 + p * 6.0), cos(uv.x * 12.0 + p * 5.0)) * 0.035 * sp;
    vec2 u2 = clamp(uv + w, 0.0, 1.0);
    float m = smoothstep(0.42, 0.58, uv.x * 0.6 + uv.y * 0.4 + (sin(uv.y * 12.0 + p * 6.0)) * 0.12 + (p - 0.5) * 0.7);
    outc = mix(sampleA(u2), sampleB(u2), m);
  }

  outColor = vec4(clamp(outc, 0.0, 1.0), 1.0);
}`;

// A tiny helper injected as a function declaration for the film burn case.
// (GLSL requires functions at global scope; the placeholder above is replaced at module load.)
export const TRANSITION_FRAGMENT_FINAL = TRANSITION_FRAGMENT.replace(
  "vec3 sampleB(vec2 uv) { return texture(uB, clamp(uv, vec2(0.0), vec2(1.0))).rgb; }",
  "vec3 sampleB(vec2 uv) { return texture(uB, clamp(uv, vec2(0.0), vec2(1.0))).rgb; }\nvec3 screenBurn(vec3 a, vec3 b) { return 1.0 - (1.0 - a) * (1.0 - b); }",
);

export const TRANSITION_INDEX: Record<string, number> = {
  dissolve: 0, dipBlack: 1, dipWhite: 2, additive: 3, filmBurn: 4, lightLeak: 5, blurDissolve: 6, flash: 7, gradient: 8, soft: 9,
  slideLeft: 10, slideRight: 11, slideUp: 12, slideDown: 13, pushLeft: 14, pushRight: 15, pushUp: 16, pushDown: 17, coverLeft: 18, revealRight: 19,
  wipeLeft: 20, wipeRight: 21, wipeUp: 22, wipeDown: 23, circleIris: 24, diamondIris: 25, clockWipe: 26, barnDoor: 27, venetian: 28, diagonalWipe: 29,
  whipPanLeft: 30, whipPanRight: 31, zoomBlurIn: 32, zoomBlurOut: 33, spin: 34, spiral: 35, glitchCut: 36, rgbSplit: 37, bounceZoom: 38, liquidWarp: 39,
};

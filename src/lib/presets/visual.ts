import type { EffectPreset, TransitionPreset } from "../types";

export const TRANSITION_CATEGORIES: { id: TransitionPreset["category"]; label: string }[] = [
  { id: "dissolve", label: "Dissolves & Fades" },
  { id: "slide", label: "Slides & Pushes" },
  { id: "wipe", label: "Geometric Wipes & Irises" },
  { id: "optical", label: "Optical & Camera" },
];

const DISSOLVE: [string, string, string, number][] = [
  ["Cross Dissolve", "dissolve", "Classic smooth blend between clips", 0.8],
  ["Dip to Black", "dipBlack", "Fade through black", 0.7],
  ["Dip to White", "dipWhite", "Fade through white light", 0.7],
  ["Additive Dissolve", "additive", "Bright additive light blend", 0.8],
  ["Film Burn", "filmBurn", "Warm organic burn-through", 1.1],
  ["Light Leak Fade", "lightLeak", "Sunlight leak transition", 1.0],
  ["Focus Pull", "blurDissolve", "Soft defocus blend", 0.8],
  ["Flash Fade", "flash", "Quick white flash to next clip", 0.4],
  ["Gradient Fade", "gradient", "Directional luminance fade", 0.9],
  ["Soft Dip", "soft", "Gentle lifted-black dissolve", 1.0],
];

const SLIDE: [string, string, string, number][] = [
  ["Slide Left", "slideLeft", "Next clip slides in from the right", 0.6],
  ["Slide Right", "slideRight", "Next clip slides in from the left", 0.6],
  ["Slide Up", "slideUp", "Next clip rises into view", 0.6],
  ["Slide Down", "slideDown", "Next clip drops into view", 0.6],
  ["Push Left", "pushLeft", "Camera pushes both clips left", 0.6],
  ["Push Right", "pushRight", "Camera pushes both clips right", 0.6],
  ["Push Up", "pushUp", "Camera cranes both clips upward", 0.6],
  ["Push Down", "pushDown", "Camera drops both clips downward", 0.6],
  ["Cover Left", "coverLeft", "New clip sweeps over the old one", 0.55],
  ["Reveal Right", "revealRight", "Old clip uncovers the new one", 0.55],
];

const WIPE: [string, string, string, number][] = [
  ["Wipe Left", "wipeLeft", "Clean linear wipe from right to left", 0.6],
  ["Wipe Right", "wipeRight", "Clean linear wipe from left to right", 0.6],
  ["Wipe Up", "wipeUp", "Clean vertical wipe upward", 0.6],
  ["Wipe Down", "wipeDown", "Clean vertical wipe downward", 0.6],
  ["Circle Iris", "circleIris", "Circular iris expansion", 0.7],
  ["Diamond Iris", "diamondIris", "Diamond-shaped aperture", 0.7],
  ["Clock Wipe", "clockWipe", "Radial clock-hand sweep", 0.7],
  ["Barn Door", "barnDoor", "Split opening wipe", 0.7],
  ["Venetian Blinds", "venetian", "Horizontal slat reveal", 0.8],
  ["Diagonal Wipe", "diagonalWipe", "Angled corner-to-corner sweep", 0.6],
];

const OPTICAL: [string, string, string, number][] = [
  ["Whip Pan Left", "whipPanLeft", "Motion-blurred whip pan", 0.4],
  ["Whip Pan Right", "whipPanRight", "Reverse motion-blurred whip pan", 0.4],
  ["Zoom Blur In", "zoomBlurIn", "Rush forward with radial blur", 0.5],
  ["Zoom Blur Out", "zoomBlurOut", "Pull back with radial blur", 0.5],
  ["Spin", "spin", "Fast rotational transition", 0.55],
  ["Spiral", "spiral", "Twisting vortex blend", 0.6],
  ["Glitch Cut", "glitchCut", "Digital slice distortion", 0.35],
  ["RGB Split", "rgbSplit", "Chromatic channel separation", 0.45],
  ["Bounce Zoom", "bounceZoom", "Overshoot zoom cut", 0.5],
  ["Liquid Warp", "liquidWarp", "Wavy refraction morph", 0.6],
];

function tr(category: TransitionPreset["category"], rows: [string, string, string, number][], offset: number): TransitionPreset[] {
  return rows.map(([name, kind, description, duration], i) => ({
    id: `tr-${category}-${String(offset + i + 1).padStart(2, "0")}`,
    name,
    category,
    description,
    kind,
    duration,
  }));
}

export const TRANSITION_PRESETS: TransitionPreset[] = [
  ...tr("dissolve", DISSOLVE, 0),
  ...tr("slide", SLIDE, 10),
  ...tr("wipe", WIPE, 20),
  ...tr("optical", OPTICAL, 30),
];

export const EFFECT_CATEGORIES: { id: EffectPreset["category"]; label: string }[] = [
  { id: "film", label: "Film & Cinema LUTs" },
  { id: "optics", label: "Blurs & Optics" },
  { id: "retro", label: "Stylize & Retro" },
  { id: "light", label: "Light & Glow" },
];

const FILM: [string, string, string, number][] = [
  ["Monochrome Noir", "noir", "High-contrast silver cinema", 100],
  ["Teal & Orange", "tealOrange", "Blockbuster color contrast", 85],
  ["Kodak Warm", "kodakWarm", "Golden nostalgic film stock", 80],
  ["Fuji Cool", "fujiCool", "Muted cool shadows", 80],
  ["Bleach Bypass", "bleachBypass", "Desaturated metallic contrast", 85],
  ["Cinematic LUT", "cinematic", "Balanced theatrical grade", 75],
  ["Day for Night", "dayForNight", "Cool moonlight look", 80],
  ["Sepia Memory", "sepia", "Faded antique warmth", 90],
  ["Cross Process", "crossProcess", "Wild slide-film color shift", 75],
  ["Monochrome", "monochrome", "Clean black and white", 100],
];

const OPTICS: [string, string, string, number][] = [
  ["Gaussian Blur", "gaussian", "Smooth lens-style blur", 45],
  ["Radial Blur", "radialBlur", "Spun zoom blur", 45],
  ["Directional Blur", "directionalBlur", "Horizontal motion blur", 45],
  ["Tilt-Shift", "tiltShift", "Miniature focus band", 75],
  ["Bokeh", "bokeh", "Dreamy out-of-focus highlights", 65],
  ["Sharpen", "sharpen", "Crisp detail enhancement", 55],
  ["Vignette", "vignette", "Darkened lens corners", 60],
  ["Prism Blur", "prismBlur", "Rainbow edge refraction", 55],
  ["Anamorphic Blur", "anamorphicBlur", "Wide horizontal softness", 50],
  ["Defocus", "defocus", "Soft focus diffusion", 50],
];

const RETRO: [string, string, string, number][] = [
  ["VHS", "vhs", "Tape wobble, noise and color bleed", 70],
  ["CRT Scanlines", "crt", "Phosphor lines and curvature glow", 65],
  ["Halftone", "halftone", "Print dot pattern", 80],
  ["Pixelate", "pixelate", "Retro mosaic pixels", 70],
  ["Duotone", "duotone", "Two-color poster treatment", 85],
  ["Glitch", "glitch", "Digital block displacement", 65],
  ["Dither", "dither", "Ordered retro dithering", 75],
  ["Posterize", "posterize", "Reduced color bands", 70],
  ["Negative", "negative", "Inverted film colors", 100],
  ["Lomo", "lomo", "Saturated vignette cross-process", 80],
];

const LIGHT: [string, string, string, number][] = [
  ["Bloom", "bloom", "Soft highlight bloom", 65],
  ["Anamorphic Flare", "anamorphicFlare", "Blue horizontal streak flares", 65],
  ["Prism", "prism", "Split spectral color refraction", 55],
  ["Chromatic Aberration", "chromatic", "RGB lens fringing", 55],
  ["Film Grain", "grain", "Organic 35mm texture", 45],
  ["Light Leak", "lightLeak", "Warm edge light bleed", 60],
  ["Lens Flare", "lensFlare", "Warm optical flare spot", 55],
  ["Dream Glow", "glow", "Romantic soft halation glow", 65],
  ["Halation", "halation", "Red-orange highlight fringe", 60],
  ["Starburst", "starburst", "Sparkling star highlights", 60],
];

function fx(category: EffectPreset["category"], rows: [string, string, string, number][], offset: number): EffectPreset[] {
  return rows.map(([name, shader, description, amount], i) => ({
    id: `fx-${category}-${String(offset + i + 1).padStart(2, "0")}`,
    name,
    category,
    description,
    shader,
    amount,
    params: { variant: i },
  }));
}

export const EFFECT_PRESETS: EffectPreset[] = [
  ...fx("film", FILM, 0),
  ...fx("optics", OPTICS, 10),
  ...fx("retro", RETRO, 20),
  ...fx("light", LIGHT, 30),
];

export const EFFECT_SHADER_INDEX: Record<string, number> = {
  none: 0,
  noir: 1, tealOrange: 2, kodakWarm: 3, fujiCool: 4, bleachBypass: 5, cinematic: 6,
  dayForNight: 7, sepia: 8, crossProcess: 9, monochrome: 10,
  gaussian: 11, radialBlur: 12, directionalBlur: 13, tiltShift: 14, bokeh: 15,
  sharpen: 16, vignette: 17, prismBlur: 18, anamorphicBlur: 19, defocus: 20,
  vhs: 21, crt: 22, halftone: 23, pixelate: 24, duotone: 25, glitch: 26,
  dither: 27, posterize: 28, negative: 29, lomo: 30,
  bloom: 31, anamorphicFlare: 32, prism: 33, chromatic: 34, grain: 35,
  lightLeak: 36, lensFlare: 37, glow: 38, halation: 39, starburst: 40,
};

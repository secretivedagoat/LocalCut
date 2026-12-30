import { clamp, type Clip, type ColorGrade, type Easing, type Keyframe, type Transform } from "./types";

function ease(t: number, mode: Easing): number {
  switch (mode) {
    case "easeIn":
      return t * t * t;
    case "easeOut":
      return 1 - Math.pow(1 - t, 3);
    case "bezier":
      return t * t * (3 - 2 * t);
    default:
      return t;
  }
}

/** Evaluate a clip keyframe track at a clip-local time (seconds). */
export function evalKeyframes(clip: Clip, property: string, localTime: number, base: number): number {
  const kfs = clip.keyframes.filter((k) => k.property === property).sort((a, b) => a.time - b.time);
  if (kfs.length === 0) return base;
  if (localTime <= kfs[0].time) return kfs[0].value;
  if (localTime >= kfs[kfs.length - 1].time) return kfs[kfs.length - 1].value;
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = Math.max(1e-6, b.time - a.time);
      const u = ease(clamp((localTime - a.time) / span, 0, 1), b.easing);
      return a.value + (b.value - a.value) * u;
    }
  }
  return base;
}

export function hasKeyframes(clip: Clip, property: string): boolean {
  return clip.keyframes.some((k) => k.property === property);
}

export const KEYFRAME_PROPERTIES = ["x", "y", "scale", "rotation", "opacity", "exposure", "saturation", "blur", "flash", "volume"] as const;

export function keyframedTransform(clip: Clip, localTime: number): Transform {
  const t = clip.transform;
  return {
    ...t,
    x: evalKeyframes(clip, "x", localTime, t.x),
    y: evalKeyframes(clip, "y", localTime, t.y),
    scale: evalKeyframes(clip, "scale", localTime, t.scale),
    rotation: evalKeyframes(clip, "rotation", localTime, t.rotation),
    anchorX: evalKeyframes(clip, "anchorX", localTime, t.anchorX),
    anchorY: evalKeyframes(clip, "anchorY", localTime, t.anchorY),
  };
}

export function keyframedOpacity(clip: Clip, localTime: number): number {
  return clamp(evalKeyframes(clip, "opacity", localTime, clip.opacity), 0, 100);
}

export function keyframedGrade(clip: Clip, localTime: number): ColorGrade {
  const g = clip.grade;
  return {
    ...g,
    exposure: evalKeyframes(clip, "exposure", localTime, g.exposure),
    contrast: evalKeyframes(clip, "contrast", localTime, g.contrast),
    saturation: evalKeyframes(clip, "saturation", localTime, g.saturation),
    vignette: evalKeyframes(clip, "vignette", localTime, g.vignette),
    blur: evalKeyframes(clip, "blur", localTime, g.blur),
  };
}

export function flashAt(clip: Clip, localTime: number): number {
  return clamp(evalKeyframes(clip, "flash", localTime, 0), 0, 1.5);
}

export function toggleKeyframe(clip: Clip, property: string, localTime: number, value: number, easing: Easing = "easeInOut" as Easing): { clip: Clip; added: boolean } {
  const existing = clip.keyframes.find((k) => k.property === property && Math.abs(k.time - localTime) < 0.025);
  if (existing) {
    return { clip: { ...clip, keyframes: clip.keyframes.filter((k) => k.id !== existing.id) }, added: false };
  }
  const kf: Keyframe = {
    id: `kf_${Math.random().toString(36).slice(2, 9)}`,
    property,
    time: Math.max(0, Math.min(clip.duration, localTime)),
    value,
    easing,
  };
  return { clip: { ...clip, keyframes: [...clip.keyframes, kf].sort((a, b) => a.time - b.time) }, added: true };
}

/** Source media time for a clip-local timeline time, honoring constant speed, reverse, freeze and ramps. */
export function sourceTimeAt(clip: Clip, localTime: number, assetDuration: number): number {
  const dur = Math.max(0.0001, clip.duration);
  const local = clamp(localTime, 0, dur);
  if (clip.freezeAt != null) return clamp(clip.freezeAt, 0, Math.max(0, assetDuration - 0.001));
  let mapped = local * clip.speed;
  if (clip.speedRamp && clip.speedRamp.length >= 2) {
    const pts = [...clip.speedRamp].sort((a, b) => a.t - b.t);
    const totalSource = Math.min(dur * clip.speed, Math.max(0.01, assetDuration - clip.inPoint));
    let integral = 0;
    const u = local / dur;
    const sampleSpeed = (x: number) => {
      if (x <= pts[0].t) return pts[0].speed;
      for (let i = 0; i < pts.length - 1; i++) {
        if (x >= pts[i].t && x <= pts[i + 1].t) {
          const k = (x - pts[i].t) / Math.max(1e-6, pts[i + 1].t - pts[i].t);
          return pts[i].speed + (pts[i + 1].speed - pts[i].speed) * k;
        }
      }
      return pts[pts.length - 1].speed;
    };
    let total = 0;
    const steps = 60;
    for (let i = 0; i < steps; i++) total += sampleSpeed((i + 0.5) / steps) / steps;
    const upto = Math.max(1, Math.floor(u * steps));
    for (let i = 0; i < upto; i++) integral += sampleSpeed((i + 0.5) / steps) / steps;
    if (u < 1 && upto < steps) integral += (sampleSpeed(u) / steps) * (u * steps - Math.floor(u * steps));
    mapped = (integral / Math.max(1e-6, total)) * totalSource;
    if (!clip.reverse) return clamp(clip.inPoint + mapped, 0, Math.max(0, assetDuration - 0.001));
  }
  if (clip.reverse) return clamp(clip.inPoint + (dur - local) * clip.speed, 0, Math.max(0, assetDuration - 0.001));
  return clamp(clip.inPoint + mapped, 0, Math.max(0, assetDuration - 0.001));
}

export function totalSourceTime(clip: Clip, assetDuration: number): number {
  return sourceTimeAt(clip, clip.duration, assetDuration);
}

/** Build speed-ramp keyframe points from a preset string "t:speed,...". */
export function parseSpeedRamp(points: string): { t: number; speed: number }[] {
  return points
    .split(",")
    .map((pair) => pair.split(":").map(Number))
    .filter((p) => p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map(([t, speed]) => ({ t: clamp(t, 0, 1), speed: clamp(speed, 0.1, 8) }))
    .sort((a, b) => a.t - b.t);
}

"use client";

import { parseSpeedRamp, sourceTimeAt } from "@/lib/keyframes";
import {
  clamp,
  createClip,
  defaultAudio,
  defaultCrop,
  defaultGrade,
  defaultText,
  defaultTransform,
  defaultCompressor,
  defaultEQ,
  uid,
  type AudioPreset,
  type Clip,
  type EffectPreset,
  type MediaAsset,
  type MotionPreset,
  type Project,
  type TextPreset,
  type Track,
  type TrackKind,
  type TransitionPreset,
} from "@/lib/types";

export const MIN_CLIP = 0.04;

export function cloneProject(project: Project): Project {
  return JSON.parse(JSON.stringify(project)) as Project;
}

export function clipEnd(clip: Clip): number {
  return clip.start + clip.duration;
}

/** Visible timeline length: at least the project duration, and always long enough for every clip. */
export function timelineLength(project: Project): number {
  let end = project.duration;
  for (const c of project.clips) end = Math.max(end, clipEnd(c));
  return Math.max(1, end + 1);
}

export function projectContentEnd(project: Project): number {
  let end = 0;
  for (const c of project.clips) end = Math.max(end, clipEnd(c));
  return end;
}

export function clipsOnTrack(project: Project, trackId: string): Clip[] {
  return project.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start);
}

function accepts(track: Track, kind: Clip["kind"]): boolean {
  if (track.kind === "audio") return kind === "audio";
  if (track.kind === "text") return kind === "text";
  return kind === "video" || kind === "image" || kind === "text";
}

/** Pick the best track for a new clip: preferred track, else the lowest compatible track with free space. */
export function chooseTrack(project: Project, kind: Clip["kind"], start: number, duration: number, preferredId?: string | null): Track {
  const preferred = preferredId ? project.tracks.find((t) => t.id === preferredId) : undefined;
  if (preferred && accepts(preferred, kind)) return preferred;
  const compatible = project.tracks.filter((t) => accepts(t, kind) && !t.locked);
  if (compatible.length === 0) {
    const fallback = project.tracks.find((t) => t.kind === (kind === "audio" ? "audio" : kind === "text" ? "text" : "video"));
    if (fallback) return fallback;
    return project.tracks[0];
  }
  const ordered = kind === "text" ? compatible : [...compatible].reverse();
  const free = ordered.find((t) => !clipsOnTrack(project, t.id).some((c) => start < clipEnd(c) - 1e-6 && start + duration > c.start + 1e-6));
  return free ?? (kind === "text" ? compatible[compatible.length - 1] : compatible[compatible.length - 1]);
}

export function clipFromAsset(asset: MediaAsset, trackId: string, start: number, opts: { inPoint?: number; duration?: number; name?: string } = {}): Clip {
  const duration = opts.duration ?? (asset.kind === "image" ? 5 : Math.max(0.1, asset.duration));
  const color = asset.kind === "audio" ? "#8b5cf6" : asset.kind === "image" ? "#14b8a6" : "#6366f1";
  return createClip({
    trackId,
    kind: asset.kind,
    assetId: asset.id,
    name: opts.name ?? asset.name,
    start: Math.max(0, start),
    duration,
    inPoint: opts.inPoint ?? 0,
    color,
  });
}

const TEXT_DURATION: Record<TextPreset["category"], number> = { title: 4, lower: 3.5, caption: 3, overlay: 3 };

export function buildTextClip(preset: TextPreset, trackId: string, start: number, opts: { name?: string; duration?: number } = {}): Clip {
  const duration = opts.duration ?? TEXT_DURATION[preset.category] ?? 3.5;
  const text = {
    ...defaultText(),
    ...preset.style,
    content: preset.content,
    template: preset.category,
    fontFamily: preset.style.fontFamily ?? defaultText().fontFamily,
    fontWeight: preset.style.fontWeight ?? defaultText().fontWeight,
  };
  const transform = { ...defaultTransform(), ...(preset.transform ?? {}) };
  const fade = preset.category === "caption" ? [] : [
    { id: uid("kf"), property: "opacity", time: 0, value: 0, easing: "easeOut" as const },
    { id: uid("kf"), property: "opacity", time: 0.22, value: 100, easing: "linear" as const },
    { id: uid("kf"), property: "opacity", time: Math.max(0.25, duration - 0.22), value: 100, easing: "easeIn" as const },
    { id: uid("kf"), property: "opacity", time: duration, value: 0, easing: "linear" as const },
  ];
  return createClip({
    trackId,
    kind: "text",
    name: opts.name ?? `${preset.category === "title" ? "Title" : preset.category === "lower" ? "Lower Third" : preset.category === "caption" ? "Caption" : "Overlay"} · ${preset.name}`,
    start: Math.max(0, start),
    duration,
    color: preset.category === "overlay" ? "#f97316" : preset.category === "caption" ? "#ec4899" : "#db2777",
    text,
    transform,
    keyframes: fade,
  });
}

export function effectFromPreset(preset: EffectPreset, amount?: number) {
  return { uid: uid("fx"), presetId: preset.id, name: preset.name, shader: preset.shader, amount: clamp(amount ?? preset.amount, 0, 100) };
}

export function applyEffect(clip: Clip, preset: EffectPreset, amount?: number): Clip {
  const fx = effectFromPreset(preset, amount);
  if (clip.effects.length >= 4) {
    return { ...clip, effects: [...clip.effects.slice(0, 3), fx] };
  }
  return { ...clip, effects: [...clip.effects, fx] };
}

export function applyTransition(clip: Clip, preset: TransitionPreset): Clip {
  return {
    ...clip,
    transitionOut: { presetId: preset.id, kind: preset.kind, name: preset.name, duration: clamp(preset.duration, 0.1, 3) },
  };
}

export function applyAudioPreset(clip: Clip, preset: AudioPreset): Clip {
  return {
    ...clip,
    audio: {
      ...clip.audio,
      gainDb: clamp(preset.gainDb, -60, 12),
      pan: clamp(preset.pan, -100, 100),
      eq: { ...defaultEQ(), ...preset.eq },
      compressor: { ...defaultCompressor(), ...preset.compressor },
      gateDb: clamp(preset.gateDb, -90, 0),
      reverb: clamp(preset.reverb, 0, 100),
    },
  };
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function withoutProperties(clip: Clip, props: string[]): Clip {
  return { ...clip, keyframes: clip.keyframes.filter((k) => !props.includes(k.property)) };
}

export function applyMotionPreset(clip: Clip, preset: MotionPreset): Clip {
  const p = preset.params ?? {};
  const dur = Math.max(0.1, clip.duration);
  if (preset.kind === "shake") {
    const ampX = num(p.ampX, 18) * 2.2;
    const ampY = num(p.ampY, 18) * 2.2;
    const rot = num(p.rot, 1.5);
    const freq = Math.max(0.2, num(p.freq, 6));
    const decay = num(p.decay, 0) > 0;
    const n = clamp(Math.round(dur / 0.06), 10, 160);
    const kfs: Clip["keyframes"] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const t = u * dur;
      const env = decay ? Math.exp(-u * 4.2) * (1 - u * 0.25) : 1;
      const x = ampX * env * Math.sin(t * freq * 2.55 + 0.6) * Math.cos(t * freq * 1.15);
      const y = ampY * env * Math.sin(t * freq * 3.1 + 1.9 + Math.sin(t * 9.3));
      const r = rot * env * Math.sin(t * freq * 2.25 + 0.2 + Math.sin(t * 5.7) * 0.6);
      kfs.push({ id: uid("kf"), property: "x", time: t, value: x, easing: "linear" });
      kfs.push({ id: uid("kf"), property: "y", time: t, value: y, easing: "linear" });
      kfs.push({ id: uid("kf"), property: "rotation", time: t, value: r, easing: "linear" });
    }
    const base = withoutProperties(clip, ["x", "y", "rotation"]);
    return { ...base, keyframes: [...base.keyframes, ...kfs].sort((a, b) => a.time - b.time) };
  }
  if (preset.kind === "flash") {
    const peak = clamp(num(p.peak, 100) / 100, 0, 1.5);
    const strobe = Math.round(num(p.strobe, 0));
    const decay = num(p.decay, 0) > 0;
    const kfs: Clip["keyframes"] = [];
    if (strobe > 0) {
      for (let k = 0; k < strobe; k++) {
        const t0 = (dur * (k + 0.2)) / (strobe + 0.35);
        const t1 = Math.min(dur, t0 + Math.max(0.05, Math.min(0.14, dur / (strobe * 3))));
        kfs.push({ id: uid("kf"), property: "flash", time: t0, value: peak, easing: "linear" });
        kfs.push({ id: uid("kf"), property: "flash", time: t1, value: 0, easing: "linear" });
      }
    } else if (decay) {
      kfs.push({ id: uid("kf"), property: "flash", time: 0, value: peak, easing: "easeOut" });
      kfs.push({ id: uid("kf"), property: "flash", time: Math.min(dur, Math.max(0.35, dur * 0.4)), value: 0, easing: "linear" });
    } else {
      kfs.push({ id: uid("kf"), property: "flash", time: 0, value: 0, easing: "linear" });
      kfs.push({ id: uid("kf"), property: "flash", time: dur * 0.3, value: peak, easing: "easeOut" });
      kfs.push({ id: uid("kf"), property: "flash", time: dur * 0.7, value: peak, easing: "easeIn" });
      kfs.push({ id: uid("kf"), property: "flash", time: dur, value: 0, easing: "linear" });
    }
    const base = withoutProperties(clip, ["flash"]);
    return {
      ...base,
      flashColor: typeof p.color === "string" ? p.color : "#ffffff",
      keyframes: [...base.keyframes, ...kfs].sort((a, b) => a.time - b.time),
    };
  }
  if (preset.kind === "speedRamp") {
    const points = parseSpeedRamp(String(p.points ?? "0:1,1:1"));
    const avg = points.reduce((s, x) => s + x.speed, 0) / Math.max(1, points.length);
    return { ...clip, speedRamp: points.length >= 2 ? points : undefined, freezeAt: null, speed: clamp(avg, 0.1, 8) };
  }
  if (preset.kind === "kenBurns") {
    const base = withoutProperties(clip, ["scale", "x", "y", "rotation"]);
    const kfs: Clip["keyframes"] = [
      { id: uid("kf"), property: "scale", time: 0, value: num(p.fromScale, 100), easing: "linear" },
      { id: uid("kf"), property: "scale", time: dur, value: num(p.toScale, 110), easing: "linear" },
      { id: uid("kf"), property: "x", time: 0, value: num(p.fromX, 0), easing: "linear" },
      { id: uid("kf"), property: "x", time: dur, value: num(p.toX, 0), easing: "linear" },
      { id: uid("kf"), property: "y", time: 0, value: num(p.fromY, 0), easing: "linear" },
      { id: uid("kf"), property: "y", time: dur, value: num(p.toY, 0), easing: "linear" },
      { id: uid("kf"), property: "rotation", time: 0, value: num(p.fromRot, 0), easing: "linear" },
      { id: uid("kf"), property: "rotation", time: dur, value: num(p.toRot, 0), easing: "linear" },
    ];
    return { ...base, freezeAt: null, keyframes: [...base.keyframes, ...kfs].sort((a, b) => a.time - b.time) };
  }
  return clip;
}

/** Split a clip at an absolute timeline time. Returns null when the cut is on or outside an edge. */
export function splitClipAt(clip: Clip, time: number, assetDuration: number): [Clip, Clip] | null {
  if (time <= clip.start + MIN_CLIP || time >= clip.start + clip.duration - MIN_CLIP) return null;
  const leftDur = time - clip.start;
  const rightDur = clip.duration - leftDur;
  const assetDur = clip.kind === "text" || clip.kind === "image" ? Math.max(clip.inPoint + clip.duration * clip.speed, assetDuration, clip.duration) : assetDuration;
  const rightIn = time >= clip.start ? sourceTimeAt(clip, leftDur, Math.max(assetDur, clip.inPoint + rightDur * clip.speed + 0.001)) : clip.inPoint;

  const left: Clip = {
    ...JSON.parse(JSON.stringify(clip)),
    id: uid("clip"),
    duration: leftDur,
    transitionOut: undefined,
    keyframes: clip.keyframes.filter((k) => k.time <= leftDur + 1e-6).map((k) => ({ ...k })),
  };
  const right: Clip = {
    ...JSON.parse(JSON.stringify(clip)),
    id: uid("clip"),
    start: time,
    duration: rightDur,
    inPoint: rightIn,
    transitionIn: undefined,
    linkedId: null,
    keyframes: clip.keyframes
      .filter((k) => k.time > leftDur + 1e-6)
      .map((k) => ({ ...k, id: uid("kf"), time: k.time - leftDur })),
  };
  // The right half keeps the outgoing transition; the left half keeps the incoming one.
  if (clip.transitionOut) right.transitionOut = { ...clip.transitionOut };
  left.transitionOut = undefined;
  return [left, right];
}

export function splitProjectAt(project: Project, time: number, onlyIds: string[] | null, assetDurations: Record<string, number>): Project {
  const clips: Clip[] = [];
  let changed = false;
  for (const clip of project.clips) {
    const targeted = onlyIds && onlyIds.length > 0 ? onlyIds.includes(clip.id) : true;
    if (targeted && time > clip.start + MIN_CLIP && time < clip.start + clip.duration - MIN_CLIP) {
      const assetDur = clip.assetId ? assetDurations[clip.assetId] ?? clip.inPoint + clip.duration : clip.duration;
      const parts = splitClipAt(clip, time, assetDur);
      if (parts) {
        clips.push(parts[0], parts[1]);
        changed = true;
        continue;
      }
    }
    clips.push(clip);
  }
  return changed ? { ...project, clips } : project;
}

/** Delete clips. With ripple = true, later clips on the same track close the gap. */
export function deleteClips(project: Project, ids: string[], ripple: boolean): Project {
  const idSet = new Set(ids);
  const removed = project.clips.filter((c) => idSet.has(c.id)).sort((a, b) => a.start - b.start);
  if (removed.length === 0) return project;
  let clips = project.clips.filter((c) => !idSet.has(c.id));
  if (ripple) {
    for (const r of removed) {
      clips = clips.map((c) => {
        if (c.trackId !== r.trackId) return c;
        if (c.start >= clipEnd(r) - 1e-6) return { ...c, start: Math.max(0, c.start - r.duration) };
        if (c.start >= r.start - 1e-6) return { ...c, start: r.start };
        return c;
      });
    }
  }
  const end = clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
  return { ...project, clips, duration: Math.max(1, end > 0 ? Math.max(end + 1, Math.min(project.duration, end + 1)) : 1) };
}

export function duplicateClips(project: Project, ids: string[]): { project: Project; newIds: string[] } {
  const picked = project.clips.filter((c) => ids.includes(c.id));
  if (picked.length === 0) return { project, newIds: [] };
  const minStart = Math.min(...picked.map((c) => c.start));
  const maxEnd = Math.max(...picked.map((c) => clipEnd(c)));
  const span = maxEnd - minStart;
  const trackEnds = new Map<string, number>();
  for (const c of picked) trackEnds.set(c.trackId, Math.max(trackEnds.get(c.trackId) ?? 0, clipEnd(c)));
  const targetStart = Math.min(...[...trackEnds.values()]);
  void targetStart;
  const copies = picked.map((c) => {
    const copy: Clip = {
      ...JSON.parse(JSON.stringify(c)),
      id: uid("clip"),
      start: c.start + span,
      linkedId: null,
      keyframes: c.keyframes.map((k) => ({ ...k, id: uid("kf") })),
      effects: c.effects.map((f) => ({ ...f, uid: uid("fx") })),
    };
    return copy;
  });
  return { project: { ...project, clips: [...project.clips, ...copies] }, newIds: copies.map((c) => c.id) };
}

export function addTrack(project: Project, kind: TrackKind): Project {
  const existing = project.tracks.filter((t) => t.kind === kind);
  if (existing.length >= 8) return project;
  const index = existing.length + 1;
  const track: Track = {
    id: uid("track"),
    kind,
    name: kind === "audio" ? `A${index}` : kind === "text" ? `T${index}` : `V${index}`,
    muted: false,
    solo: false,
    locked: false,
    hidden: false,
    height: kind === "audio" ? 58 : 66,
  };
  const tracks = [...project.tracks];
  if (kind === "video") {
    const firstAudio = tracks.findIndex((t) => t.kind === "audio");
    tracks.splice(firstAudio < 0 ? tracks.length : firstAudio, 0, track);
  } else if (kind === "audio") {
    tracks.push(track);
  } else {
    tracks.unshift(track);
  }
  return { ...project, tracks };
}

export function removeTrack(project: Project, trackId: string): Project {
  return {
    ...project,
    tracks: project.tracks.filter((t) => t.id !== trackId),
    clips: project.clips.filter((c) => c.trackId !== trackId),
  };
}

/** Remove silent source ranges from an audio clip and close the gaps. */
export function cutSilencesFromClip(
  project: Project,
  clip: Clip,
  regions: { start: number; end: number }[],
): { project: Project; removed: number } {
  if (clip.kind !== "audio" || regions.length === 0) return { project, removed: 0 };
  const speed = Math.max(0.05, clip.speed);
  const srcStart = clip.inPoint;
  const srcEnd = clip.inPoint + clip.duration * speed;
  // Convert source regions to clip-local timeline ranges.
  const local = regions
    .map((r) => ({ start: Math.max(srcStart, r.start), end: Math.min(srcEnd, r.end) }))
    .filter((r) => r.end - r.start > 0.12)
    .map((r) => ({ start: (r.start - srcStart) / speed, end: (r.end - srcStart) / speed }))
    .sort((a, b) => a.start - b.start);
  if (local.length === 0) return { project, removed: 0 };
  // Keep the non-silent ranges, placed back to back.
  const kept: { from: number; to: number }[] = [];
  let cursor = 0;
  for (const gap of local) {
    if (gap.start > cursor + MIN_CLIP) kept.push({ from: cursor, to: gap.start });
    cursor = Math.max(cursor, gap.end);
  }
  if (clip.duration > cursor + MIN_CLIP) kept.push({ from: cursor, to: clip.duration });
  if (kept.length === 0) return { project, removed: 0 };
  const rebuilt: Clip[] = kept.map((k, i) => ({
    ...JSON.parse(JSON.stringify(clip)),
    id: uid("clip"),
    start: clip.start,
    duration: k.to - k.from,
    inPoint: clip.reverse ? clip.inPoint : clip.inPoint + k.from * speed,
    transitionOut: i === kept.length - 1 ? clip.transitionOut : undefined,
    transitionIn: i === 0 ? clip.transitionIn : undefined,
    keyframes: clip.keyframes
      .filter((kf) => kf.time >= k.from - 1e-6 && kf.time <= k.to + 1e-6)
      .map((kf) => ({ ...kf, id: uid("kf"), time: clamp(kf.time - k.from, 0, k.to - k.from) })),
  }));
  // Re-lay the rebuilt pieces back to back from the original start.
  let pos = clip.start;
  for (const piece of rebuilt) {
    piece.start = pos;
    pos += piece.duration;
  }
  const removedTime = clip.duration - rebuilt.reduce((s, c) => s + c.duration, 0);
  const otherClips = project.clips
    .filter((c) => c.id !== clip.id)
    .map((c) => (c.trackId === clip.trackId && c.start >= clipEnd(clip) - 1e-6 ? { ...c, start: Math.max(0, c.start - removedTime) } : c));
  return { project: { ...project, clips: [...otherClips, ...rebuilt] }, removed: removedTime };
}

export function assetDurationMap(assets: MediaAsset[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of assets) out[a.id] = a.duration;
  return out;
}

export function ensureDefaultAudioParams(clip: Clip): Clip {
  return { ...clip, audio: { ...defaultAudio(), ...clip.audio } };
}

export { defaultCrop, defaultGrade };

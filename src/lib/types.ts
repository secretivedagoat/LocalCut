// Core data model shared by the landing page, editor, renderer, audio engine and exporter.

export type MediaKind = "video" | "audio" | "image";
export type ClipKind = MediaKind | "text";
export type TrackKind = "video" | "audio" | "text";
export type BlendMode = "normal" | "multiply" | "screen" | "overlay" | "add";
export type Easing = "linear" | "easeIn" | "easeOut" | "bezier";

export interface Transform {
  scale: number; // percent
  x: number; // virtual stage pixels, origin = center
  y: number;
  rotation: number; // degrees
  anchorX: number; // -100..100 (%)
  anchorY: number;
  flipH: boolean;
  flipV: boolean;
}

export interface Crop {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ChromaKey {
  enabled: boolean;
  color: string; // hex
  tolerance: number; // 0..1
  spill: number; // 0..1
}

export interface ColorGrade {
  exposure: number; // -100..100
  contrast: number;
  saturation: number;
  temperature: number;
  tint: number;
  highlights: number;
  shadows: number;
  vignette: number;
  blur: number;
}

export interface AppliedEffect {
  uid: string;
  presetId: string;
  name: string;
  shader: string;
  amount: number; // 0..100
}

export interface TransitionRef {
  presetId: string;
  kind: string;
  name: string;
  duration: number; // seconds
}

export interface EQSettings {
  lowGain: number; // dB -24..24
  lowFreq: number; // Hz
  midGain: number;
  midFreq: number;
  midQ: number;
  highGain: number;
  highFreq: number;
}

export interface CompressorSettings {
  enabled: boolean;
  threshold: number; // dB
  ratio: number;
  attack: number; // seconds
  release: number;
  knee: number;
}

export interface TextProps {
  template: string;
  content: string;
  fontFamily: string;
  fontWeight: number;
  fontSize: number; // virtual pixels
  color: string;
  bgColor: string;
  bgOpacity: number; // 0..1
  shadow: boolean;
  align: "left" | "center" | "right";
  letterSpacing: number;
  lineHeight: number;
  padding: number;
  uppercase: boolean;
  italic: boolean;
  typewriter?: boolean;
  karaoke?: boolean;
  accentColor?: string;
}

export interface Keyframe {
  id: string;
  property: string;
  time: number; // seconds, relative to clip start
  value: number;
  easing: Easing;
}

export interface AudioParams {
  gainDb: number; // -60..12
  pan: number; // -100..100
  fadeIn: number; // seconds
  fadeOut: number;
  fadeCurve: "linear" | "logarithmic";
  pitchRate: number; // 0.25..3
  eq: EQSettings;
  compressor: CompressorSettings;
  gateDb: number; // -90..0; -90 = off
  reverb: number; // 0..100
}

export interface Clip {
  id: string;
  trackId: string;
  kind: ClipKind;
  assetId?: string;
  name: string;
  start: number; // timeline seconds
  duration: number; // timeline seconds
  inPoint: number; // source seconds
  color: string;
  transform: Transform;
  crop: Crop;
  chroma: ChromaKey;
  grade: ColorGrade;
  blendMode: BlendMode;
  opacity: number; // 0..100
  effects: AppliedEffect[];
  transitionOut?: TransitionRef;
  transitionIn?: TransitionRef;
  speed: number; // 0.1..8
  reverse: boolean;
  freezeAt?: number | null;
  speedRamp?: { t: number; speed: number }[];
  keyframes: Keyframe[];
  linkedId?: string | null;
  audio: AudioParams;
  text?: TextProps;
  flashColor?: string;
  volume?: number;
}

export interface Track {
  id: string;
  kind: TrackKind;
  name: string;
  muted: boolean;
  solo: boolean;
  locked: boolean;
  hidden: boolean;
  height: number;
}

export interface Marker {
  id: string;
  time: number;
  label: string;
  color: string;
}

export interface Project {
  id: string;
  title: string;
  width: number; // virtual stage width
  height: number;
  fps: number;
  aspect: AspectId;
  tracks: Track[];
  clips: Clip[];
  markers: Marker[];
  duration: number;
  createdAt: number;
  updatedAt: number;
}

export type AspectId = "16:9" | "9:16" | "1:1" | "4:5" | "21:9" | "custom";

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  mime: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  url: string;
  hasAudio: boolean;
  origin: "file" | "demo" | "recording" | "generated";
  createdAt: number;
}

export interface TextPreset {
  id: string;
  name: string;
  category: "title" | "lower" | "caption" | "overlay";
  description: string;
  content: string;
  style: Partial<TextProps>;
  transform?: Partial<Transform>;
  custom?: boolean;
}

export interface EffectPreset {
  id: string;
  name: string;
  category: "film" | "optics" | "retro" | "light";
  description: string;
  shader: string;
  amount: number;
  params?: Record<string, number>;
  custom?: boolean;
}

export interface TransitionPreset {
  id: string;
  name: string;
  category: "dissolve" | "slide" | "wipe" | "optical";
  description: string;
  kind: string; // shader family, e.g. "dissolve", "dipBlack", "slideLeft", "circleIris"
  duration: number;
  custom?: boolean;
}

export interface AudioPreset {
  id: string;
  name: string;
  category: "vocal" | "creative" | "mastering" | "cleanup";
  description: string;
  gainDb: number;
  pan: number;
  eq: EQSettings;
  compressor: CompressorSettings;
  gateDb: number;
  reverb: number;
  custom?: boolean;
}

export interface MotionPreset {
  id: string;
  name: string;
  category: "shake" | "flash" | "motion";
  description: string;
  kind: "shake" | "flash" | "speedRamp" | "kenBurns";
  params: Record<string, number | string>;
  custom?: boolean;
}

export interface FontEntry {
  id: string;
  name: string;
  category: "sans" | "serif" | "display" | "mono" | "script";
  stack: string;
  custom?: boolean;
}

export interface ExportOptions {
  format: "mp4" | "webm" | "mov" | "gif" | "wav" | "mp3";
  resolution: "source" | "720p" | "1080p" | "1440p" | "4k";
  fps: 24 | 30 | 60;
  crf: number;
  fileName: string;
}

export interface CustomPresetFile {
  vespercutPreset: 1;
  kind: "text" | "effect" | "transition" | "motion" | "audio" | "pack";
  name: string;
  exportedAt: string;
  items: unknown[];
}

export interface StudioSettings {
  theme: "light" | "dark";
  accent: string;
  accentName: string;
  layout: "default" | "vertical" | "wide" | "compact" | "minimal" | "custom";
  borderContrast: number; // 0..100
  trackHeight: number; // px
  waveformStyle: "mirrored" | "bottom" | "bars";
  fontScale: number; // 0.8..1.3
  defaultResolution: "source" | "720p" | "1080p" | "1440p" | "4k";
  defaultFps: 24 | 30 | 60;
  defaultBitrate: number; // Mbps
  fileTemplate: string;
  shortcuts: Record<string, string>;
  customLayout?: unknown;
}

export const ASPECT_SIZES: Record<Exclude<AspectId, "custom">, { width: number; height: number }> = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
  "21:9": { width: 2520, height: 1080 },
};

export const DEFAULT_SHORTCUTS: Record<string, string> = {
  playPause: "Space",
  stepBack: "ArrowLeft",
  stepForward: "ArrowRight",
  split: "B",
  selectTool: "V",
  rippleDelete: "Shift+Backspace",
  snap: "N",
  link: "Ctrl+L",
  marker: "M",
  fitTimeline: "Shift+Z",
  freezeFrame: "Shift+F",
  copy: "Ctrl+C",
  paste: "Ctrl+V",
  undo: "Ctrl+Z",
  redo: "Ctrl+Shift+Z",
  export: "Ctrl+E",
  shortcuts: "?",
  deleteSelected: "Delete",
  airControl: "Ctrl+K",
  duplicate: "Ctrl+D",
};

export const DEFAULT_SETTINGS: StudioSettings = {
  theme: "dark",
  accent: "#7C3AED",
  accentName: "Soft Violet",
  layout: "default",
  borderContrast: 35,
  trackHeight: 64,
  waveformStyle: "mirrored",
  fontScale: 1,
  defaultResolution: "1080p",
  defaultFps: 30,
  defaultBitrate: 12,
  fileTemplate: "{project}-{date}",
  shortcuts: { ...DEFAULT_SHORTCUTS },
};

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function defaultTransform(): Transform {
  return { scale: 100, x: 0, y: 0, rotation: 0, anchorX: 0, anchorY: 0, flipH: false, flipV: false };
}

export function defaultCrop(): Crop {
  return { top: 0, bottom: 0, left: 0, right: 0 };
}

export function defaultGrade(): ColorGrade {
  return { exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, highlights: 0, shadows: 0, vignette: 0, blur: 0 };
}

export function defaultEQ(): EQSettings {
  return { lowGain: 0, lowFreq: 200, midGain: 0, midFreq: 1000, midQ: 1, highGain: 0, highFreq: 6000 };
}

export function defaultCompressor(): CompressorSettings {
  return { enabled: false, threshold: -24, ratio: 4, attack: 0.01, release: 0.25, knee: 12 };
}

export function defaultAudio(): AudioParams {
  return {
    gainDb: 0,
    pan: 0,
    fadeIn: 0,
    fadeOut: 0,
    fadeCurve: "linear",
    pitchRate: 1,
    eq: defaultEQ(),
    compressor: defaultCompressor(),
    gateDb: -90,
    reverb: 0,
  };
}

export function defaultText(): TextProps {
  return {
    template: "title",
    content: "Your story starts here",
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontWeight: 800,
    fontSize: 112,
    color: "#ffffff",
    bgColor: "#000000",
    bgOpacity: 0,
    shadow: true,
    align: "center",
    letterSpacing: 0,
    lineHeight: 1.08,
    padding: 24,
    uppercase: false,
    italic: false,
  };
}

export function createClip(partial: Partial<Clip> & Pick<Clip, "trackId" | "kind" | "start" | "duration">): Clip {
  return {
    id: uid("clip"),
    name: partial.name ?? "Clip",
    assetId: undefined,
    inPoint: 0,
    color: partial.kind === "audio" ? "#8b5cf6" : partial.kind === "text" ? "#ec4899" : "#6366f1",
    transform: defaultTransform(),
    crop: defaultCrop(),
    chroma: { enabled: false, color: "#00ff00", tolerance: 0.25, spill: 0.3 },
    grade: defaultGrade(),
    blendMode: "normal",
    opacity: 100,
    effects: [],
    speed: 1,
    reverse: false,
    freezeAt: null,
    keyframes: [],
    linkedId: null,
    audio: defaultAudio(),
    ...partial,
  };
}

export function createTrack(kind: TrackKind, index: number): Track {
  return {
    id: uid("track"),
    kind,
    name: kind === "audio" ? `A${index}` : kind === "text" ? `T${index}` : `V${index}`,
    muted: false,
    solo: false,
    locked: false,
    hidden: false,
    height: kind === "audio" ? 58 : 66,
  };
}

export function createEmptyProject(): Project {
  const videoTracks = [createTrack("video", 1), createTrack("video", 2)];
  const audioTracks = [createTrack("audio", 1), createTrack("audio", 2)];
  const textTracks = [createTrack("text", 1)];
  return {
    id: "vespercut-project",
    title: "Untitled Project",
    width: 1920,
    height: 1080,
    fps: 30,
    aspect: "16:9",
    tracks: [...textTracks, ...videoTracks.reverse(), ...audioTracks],
    clips: [],
    markers: [],
    duration: 12,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function aspectFromSize(w: number, h: number): AspectId {
  const r = w / h;
  if (Math.abs(r - 16 / 9) < 0.02) return "16:9";
  if (Math.abs(r - 9 / 16) < 0.02) return "9:16";
  if (Math.abs(r - 1) < 0.02) return "1:1";
  if (Math.abs(r - 4 / 5) < 0.02) return "4:5";
  if (Math.abs(r - 21 / 9) < 0.02) return "21:9";
  return "custom";
}

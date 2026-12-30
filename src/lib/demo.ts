"use client";

import { audioBufferToWav, computePeaks } from "./audio";
import { TEXT_PRESETS } from "./presets";
import {
  createClip,
  createEmptyProject,
  defaultText,
  uid,
  type AudioParams,
  type Clip,
  type MediaAsset,
  type Project,
  type TextPreset,
} from "./types";

export interface DemoResult {
  project: Project;
  assets: MediaAsset[];
  buffers: Record<string, AudioBuffer>;
  peaks: Record<string, Float32Array>;
}

const DEMO_SECONDS = 9;
const DEMO_FPS = 30;

/** Draw a procedural 9-second sunset / coast / abstract film onto a canvas at time t. */
export function drawDemoFrame(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const sceneLen = DEMO_SECONDS / 3;
  const scene = Math.min(2, Math.floor(t / sceneLen));
  const local = (t - scene * sceneLen) / sceneLen;
  const drift = Math.sin(t * 0.35) * 0.5 + 0.5;

  if (scene === 0) {
    // Sunset mountains.
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#20264f");
    sky.addColorStop(0.32, "#6d4b8f");
    sky.addColorStop(0.55, "#f08b6a");
    sky.addColorStop(0.72, "#ffd08a");
    sky.addColorStop(1, "#f7b267");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const sunX = w * (0.64 + local * 0.02);
    const sunY = h * (0.56 - local * 0.015);
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, h * 0.42);
    glow.addColorStop(0, "rgba(255,236,180,0.95)");
    glow.addColorStop(0.25, "rgba(255,183,120,0.55)");
    glow.addColorStop(1, "rgba(255,150,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffe2a8";
    ctx.beginPath();
    ctx.arc(sunX, sunY, h * 0.062, 0, Math.PI * 2);
    ctx.fill();
    // Soft cloud streaks.
    for (let i = 0; i < 9; i++) {
      const cx = ((i * 0.173 + t * 0.012) % 1.15) * w - w * 0.05;
      const cy = h * (0.16 + ((i * 37) % 27) / 100);
      const cw = w * (0.12 + ((i * 13) % 9) / 100);
      ctx.fillStyle = `rgba(255,${190 + i * 4},${180 + i * 3},${0.08 + (i % 3) * 0.04})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, h * 0.016, -0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    const ridges = [
      { c: "#7f5b8f", y: 0.6, amp: 0.12, ph: 0.4 },
      { c: "#5b4278", y: 0.68, amp: 0.14, ph: 1.7 },
      { c: "#3a2c5c", y: 0.77, amp: 0.12, ph: 2.6 },
      { c: "#1d1838", y: 0.88, amp: 0.09, ph: 4.1 },
    ];
    for (const r of ridges) {
      ctx.fillStyle = r.c;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) {
        const u = x / w;
        const y = h * (r.y + r.amp * (Math.sin(u * 7.2 + r.ph) * 0.5 + Math.sin(u * 17 + r.ph * 2.2) * 0.28 + Math.sin(u * 31 + r.ph) * 0.08));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
    // Mist band.
    const mist = ctx.createLinearGradient(0, h * 0.72, 0, h * 0.9);
    mist.addColorStop(0, "rgba(255,190,160,0)");
    mist.addColorStop(0.5, "rgba(255,200,170,0.22)");
    mist.addColorStop(1, "rgba(255,200,170,0)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.7, w, h * 0.24);
  } else if (scene === 1) {
    // Coastline cliffs and sea.
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, "#3b4b7a");
    sky.addColorStop(0.55, "#f09277");
    sky.addColorStop(1, "#ffd39a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffe6b0";
    ctx.beginPath();
    ctx.arc(w * 0.31, h * 0.45, h * 0.055, 0, Math.PI * 2);
    ctx.fill();
    const sea = ctx.createLinearGradient(0, h * 0.55, 0, h);
    sea.addColorStop(0, "#d99486");
    sea.addColorStop(0.28, "#8a7ba6");
    sea.addColorStop(1, "#1c2340");
    ctx.fillStyle = sea;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    // Sun reflection.
    for (let i = 0; i < 26; i++) {
      const yy = h * 0.58 + i * h * 0.015;
      const ww = w * (0.045 + ((i * 17) % 9) * 0.01) * (1 - i / 42);
      ctx.fillStyle = `rgba(255,220,170,${0.3 * (1 - i / 30)})`;
      ctx.fillRect(w * 0.31 - ww / 2 + Math.sin(t * 1.4 + i) * 10, yy, ww, h * 0.004);
    }
    // Cliff mass on the right.
    ctx.fillStyle = "#32263f";
    ctx.beginPath();
    ctx.moveTo(w * 0.56, h);
    ctx.lineTo(w * 0.64, h * 0.54);
    ctx.lineTo(w * 0.72, h * 0.4);
    ctx.lineTo(w * 0.8, h * 0.43);
    ctx.lineTo(w * 0.86, h * 0.3);
    ctx.lineTo(w, h * 0.34);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#5a3f4f";
    ctx.beginPath();
    ctx.moveTo(w * 0.64, h * 0.54);
    ctx.lineTo(w * 0.72, h * 0.4);
    ctx.lineTo(w * 0.76, h * 0.52);
    ctx.lineTo(w * 0.69, h * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#1f2b2c";
    ctx.beginPath();
    ctx.moveTo(w * 0.0, h);
    ctx.lineTo(w * 0.0, h * 0.66);
    ctx.lineTo(w * 0.12, h * 0.6);
    ctx.lineTo(w * 0.23, h * 0.7);
    ctx.lineTo(w * 0.31, h * 0.88);
    ctx.lineTo(w * 0.27, h);
    ctx.closePath();
    ctx.fill();
    // Tiny crashing surf.
    ctx.strokeStyle = "rgba(255,235,220,0.55)";
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      for (let x = w * 0.26; x < w * 0.62; x += 12) {
        const y = h * (0.77 + k * 0.045) + Math.sin(x * 0.045 + t * 2.4 + k) * 5;
        if (x === w * 0.26) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    // Violet motion-graphics studio scene.
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#12102a");
    bg.addColorStop(0.5, "#2a1c5e");
    bg.addColorStop(1, "#0c1630");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const gx = w * (0.5 + Math.sin(t * 0.9) * 0.26);
    const gy = h * (0.42 + Math.cos(t * 0.7) * 0.15);
    const glow = ctx.createRadialGradient(gx, gy, 10, gx, gy, w * 0.5);
    glow.addColorStop(0, "rgba(161,110,255,0.75)");
    glow.addColorStop(0.35, "rgba(88,80,236,0.35)");
    glow.addColorStop(1, "rgba(20,20,60,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(t * 0.12);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const r1 = h * (0.16 + 0.035 * Math.sin(t * 2 + i * 0.5));
      const r2 = h * (0.36 + 0.03 * Math.cos(t * 1.2 + i));
      ctx.strokeStyle = `hsla(${248 + (i % 5) * 10}, 85%, ${62 + (i % 4) * 4}%, ${0.18 + 0.14 * Math.sin(t + i)})`;
      ctx.lineWidth = 3 + (i % 4) * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a + 0.09) * r2, Math.sin(a + 0.09) * r2);
      ctx.stroke();
    }
    ctx.restore();
    // Floating light orbs.
    for (let i = 0; i < 14; i++) {
      const x = ((i * 0.137 + t * 0.03 * (1 + (i % 3) * 0.2)) % 1) * w;
      const y = h * (0.2 + ((i * 53) % 60) / 100) + Math.sin(t * 2 + i) * 12;
      ctx.fillStyle = `rgba(${170 + (i % 4) * 15},${130 + (i % 3) * 25},255,${0.1 + (i % 5) * 0.035})`;
      ctx.beginPath();
      ctx.arc(x, y, h * (0.012 + (i % 4) * 0.01), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Subtle film vignette baked into the source.
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,0,0,0.3)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  void drift;
}

function pickMime(): string {
  const candidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

/** Record the procedural demo film locally with Canvas capture + MediaRecorder (real time, 9 seconds). */
export async function recordDemoVideo(onProgress?: (ratio: number) => void): Promise<{ blob: Blob; mime: string }> {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") {
    throw new Error("This browser cannot record a procedural demo. Import a media file instead.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available.");
  const mime = pickMime();
  const stream = canvas.captureStream(DEMO_FPS);
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6_000_000 } : { videoBitsPerSecond: 6_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start(250);
  const started = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = (performance.now() - started) / 1000;
      drawDemoFrame(ctx, canvas.width, canvas.height, Math.min(t, DEMO_SECONDS));
      onProgress?.(Math.min(1, t / DEMO_SECONDS));
      if (t >= DEMO_SECONDS) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
  recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  await stopped;
  const blob = new Blob(chunks, { type: mime || "video/webm" });
  if (blob.size < 1000) throw new Error("Demo recording failed. Import a media file instead.");
  return { blob, mime: mime || "video/webm" };
}

function makeDemoClip(partial: Partial<Clip> & Pick<Clip, "trackId" | "kind" | "start" | "duration" | "name">): Clip {
  return createClip(partial);
}

/** Synthesize the demo music stem with OfflineAudioContext. */
export async function synthesizeDemoStem(duration = DEMO_SECONDS): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const Ctor: typeof OfflineAudioContext | undefined =
    window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Ctor) throw new Error("OfflineAudioContext is not supported.");
  const ctx = new Ctor(2, Math.floor(duration * sampleRate), sampleRate);
  const master = ctx.createGain();
  master.gain.value = 0.72;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  master.connect(comp);
  comp.connect(ctx.destination);

  const chords: number[][] = [
    [130.81, 164.81, 196.0, 246.94], // Cmaj7
    [110.0, 130.81, 164.81, 196.0], // Am7
    [87.31, 130.81, 174.61, 220.0], // Fmaj7
    [98.0, 146.83, 196.0, 246.94], // G
  ];
  const chordLen = duration / 3;
  chords.slice(0, 3).forEach((chord, ci) => {
    const start = ci * chordLen;
    chord.forEach((freq, ni) => {
      for (const detune of [-6, 6]) {
        const osc = ctx.createOscillator();
        osc.type = ni === 0 ? "sine" : "triangle";
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.09, start + 0.35);
        g.gain.setValueAtTime(0.09, start + chordLen - 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, Math.min(duration, start + chordLen + 0.25));
        osc.connect(g);
        g.connect(master);
        osc.start(start);
        osc.stop(Math.min(duration, start + chordLen + 0.3));
      }
    });
  });

  // Bass pulse.
  const bassPattern = [65.41, 65.41, 55.0, 55.0, 43.65, 43.65, 49.0, 49.0, 65.41, 65.41, 55.0, 49.0];
  bassPattern.forEach((freq, i) => {
    const start = i * (duration / bassPattern.length);
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.24, start + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
    osc.connect(filter);
    filter.connect(g);
    g.connect(master);
    osc.start(start);
    osc.stop(start + 0.6);
  });

  // Kick + hi-hat groove.
  for (let beat = 0; beat < duration * 2; beat++) {
    const t = beat * 0.5;
    const kick = ctx.createOscillator();
    const kg = ctx.createGain();
    kick.type = "sine";
    kick.frequency.setValueAtTime(150, t);
    kick.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    kg.gain.setValueAtTime(0.5, t);
    kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    kick.connect(kg);
    kg.connect(master);
    kick.start(t);
    kick.stop(t + 0.32);

    const hat = ctx.createBufferSource();
    const hb = ctx.createBuffer(1, Math.floor(sampleRate * 0.06), sampleRate);
    const hd = hb.getChannelData(0);
    for (let i = 0; i < hd.length; i++) hd[i] = (Math.random() * 2 - 1) * (1 - i / hd.length);
    hat.buffer = hb;
    const hf = ctx.createBiquadFilter();
    hf.type = "highpass";
    hf.frequency.value = 7000;
    const hg = ctx.createGain();
    hg.gain.value = beat % 2 === 0 ? 0.05 : 0.09;
    hat.connect(hf);
    hf.connect(hg);
    hg.connect(master);
    hat.start(t + 0.25);
  }

  // Shimmering arpeggio.
  const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 783.99, 659.25, 587.33];
  for (let i = 0; i < duration * 4; i++) {
    const t = i * 0.25;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = arp[i % arp.length];
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.055, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  const rendered = await ctx.startRendering();
  // Normalize to avoid clipping.
  let peak = 0;
  for (let c = 0; c < rendered.numberOfChannels; c++) {
    const data = rendered.getChannelData(c);
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  }
  if (peak > 0.92) {
    const k = 0.92 / peak;
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      const data = rendered.getChannelData(c);
      for (let i = 0; i < data.length; i++) data[i] *= k;
    }
  }
  return rendered;
}

function findTextPreset(id: string): TextPreset {
  return TEXT_PRESETS.find((p) => p.id === id) ?? TEXT_PRESETS[0];
}

export function buildDemoProject(videoAsset: MediaAsset, audioAsset: MediaAsset, stem: AudioBuffer): DemoResult {
  const project = createEmptyProject();
  project.title = "Coastal Sunset — Demo";
  project.duration = DEMO_SECONDS;
  project.updatedAt = Date.now();
  const [textTrack, v2, v1, a1] = project.tracks;
  const third = DEMO_SECONDS / 3;

  const titlePreset = findTextPreset("txt-title-02");
  const lowerPreset = findTextPreset("txt-lower-02");
  const captionPreset = findTextPreset("txt-caption-01");

  const titleAudio: AudioParams = {
    gainDb: 0, pan: 0, fadeIn: 0, fadeOut: 0, fadeCurve: "linear", pitchRate: 1,
    eq: { lowGain: 0, lowFreq: 200, midGain: 0, midFreq: 1000, midQ: 1, highGain: 0, highFreq: 6000 },
    compressor: { enabled: false, threshold: -24, ratio: 4, attack: 0.01, release: 0.25, knee: 12 },
    gateDb: -90, reverb: 0,
  };

  const c1 = makeDemoClip({
    trackId: v1.id, kind: "video", assetId: videoAsset.id, name: "01 · Sunset Mountains", start: 0, duration: third, inPoint: 0,
    color: "#6366f1",
    transitionOut: { presetId: "tr-dissolve-01", kind: "dissolve", name: "Cross Dissolve", duration: 0.65 },
    grade: { exposure: 4, contrast: 8, saturation: 6, temperature: 6, tint: 0, highlights: 0, shadows: 0, vignette: 12, blur: 0 },
  });
  const c2 = makeDemoClip({
    trackId: v1.id, kind: "video", assetId: videoAsset.id, name: "02 · Coastline", start: third, duration: third, inPoint: third,
    color: "#0ea5e9",
    effects: [{ uid: uid("fx"), presetId: "fx-film-03", name: "Kodak Warm", shader: "kodakWarm", amount: 55 }],
    transitionIn: { presetId: "tr-dissolve-01", kind: "dissolve", name: "Cross Dissolve", duration: 0.65 },
    transitionOut: { presetId: "tr-dissolve-01", kind: "dissolve", name: "Cross Dissolve", duration: 0.55 },
  });
  const c3 = makeDemoClip({
    trackId: v1.id, kind: "video", assetId: videoAsset.id, name: "03 · Violet Motion", start: third * 2, duration: third, inPoint: third * 2,
    color: "#8b5cf6",
    effects: [{ uid: uid("fx"), presetId: "fx-light-01", name: "Bloom", shader: "bloom", amount: 45 }],
    transitionIn: { presetId: "tr-dissolve-01", kind: "dissolve", name: "Cross Dissolve", duration: 0.55 },
  });

  // Picture-in-picture B-roll layer.
  const pip = makeDemoClip({
    trackId: v2.id, kind: "video", assetId: videoAsset.id, name: "B-roll · Coast PiP", start: 3.35, duration: 2.7, inPoint: third + 0.4,
    color: "#f59e0b", opacity: 100,
    transform: { scale: 44, x: 600, y: -255, rotation: -3, anchorX: 0, anchorY: 0, flipH: false, flipV: false },
    blendMode: "normal",
  });
  pip.effects = [{ uid: uid("fx"), presetId: "fx-optics-10", name: "Defocus", shader: "defocus", amount: 25 }];
  pip.keyframes = [
    { id: uid("kf"), property: "x", time: 0, value: 640, easing: "easeOut" },
    { id: uid("kf"), property: "x", time: 2.7, value: 590, easing: "easeOut" },
    { id: uid("kf"), property: "rotation", time: 0, value: -4, easing: "easeIn" },
    { id: uid("kf"), property: "rotation", time: 2.7, value: 0, easing: "easeIn" },
  ];
  pip.effects.push({ uid: uid("fx"), presetId: "fx-film-01", name: "Monochrome Noir", shader: "noir", amount: 100 });
  pip.effects = [{ uid: uid("fx"), presetId: "fx-film-01", name: "Monochrome Noir", shader: "noir", amount: 100 }];

  const titleClip = makeDemoClip({
    trackId: textTrack.id, kind: "text", name: `Title · ${titlePreset.name}`, start: 0.25, duration: 3.0, color: "#ec4899",
    text: {
      ...defaultText(),
      ...titlePreset.style,
      template: "title",
      content: "Create, Edit, Express.",
      fontFamily: titlePreset.style.fontFamily ?? defaultText().fontFamily,
      fontWeight: titlePreset.style.fontWeight ?? 700,
      fontSize: (titlePreset.style.fontSize ?? 112) * 0.82,
      color: titlePreset.style.color ?? "#ffffff",
    },
    transform: { scale: 100, x: 0, y: -40, rotation: 0, anchorX: 0, anchorY: 0, flipH: false, flipV: false },
    keyframes: [
      { id: uid("kf"), property: "opacity", time: 0, value: 0, easing: "easeOut" },
      { id: uid("kf"), property: "opacity", time: 0.35, value: 100, easing: "linear" },
      { id: uid("kf"), property: "opacity", time: 2.65, value: 100, easing: "easeIn" },
      { id: uid("kf"), property: "opacity", time: 3.0, value: 0, easing: "linear" },
      { id: uid("kf"), property: "y", time: 0, value: -10, easing: "easeOut" },
      { id: uid("kf"), property: "y", time: 3.0, value: -58, easing: "easeOut" },
    ],
    audio: { ...titleAudio },
  });

  const lowerClip = makeDemoClip({
    trackId: textTrack.id, kind: "text", name: `Lower Third · ${lowerPreset.name}`, start: 3.45, duration: 2.55, color: "#ec4899",
    text: { ...defaultText(), ...lowerPreset.style, template: "lower", content: lowerPreset.content, fontFamily: lowerPreset.style.fontFamily ?? defaultText().fontFamily },
    transform: { scale: 100, x: -640, y: 385, rotation: 0, anchorX: 0, anchorY: 0, flipH: false, flipV: false },
    keyframes: [
      { id: uid("kf"), property: "x", time: 0, value: -730, easing: "easeOut" },
      { id: uid("kf"), property: "x", time: 0.4, value: -640, easing: "easeOut" },
      { id: uid("kf"), property: "x", time: 2.15, value: -640, easing: "easeIn" },
      { id: uid("kf"), property: "x", time: 2.55, value: -760, easing: "easeIn" },
      { id: uid("kf"), property: "opacity", time: 0, value: 0, easing: "linear" },
      { id: uid("kf"), property: "opacity", time: 0.25, value: 100, easing: "linear" },
    ],
    audio: { ...titleAudio },
  });

  const captionClip = makeDemoClip({
    trackId: textTrack.id, kind: "text", name: `Caption · ${captionPreset.name}`, start: 6.35, duration: 2.35, color: "#ec4899",
    text: { ...defaultText(), ...captionPreset.style, template: "caption", content: "Create, edit, and express everything in your browser", fontFamily: captionPreset.style.fontFamily ?? defaultText().fontFamily },
    transform: { scale: 100, x: 0, y: 415, rotation: 0, anchorX: 0, anchorY: 0, flipH: false, flipV: false },
    audio: { ...titleAudio },
  });

  const stemClip = makeDemoClip({
    trackId: a1.id, kind: "audio", assetId: audioAsset.id, name: "Synth Stem · Midnight Drive", start: 0, duration: DEMO_SECONDS, inPoint: 0,
    color: "#8b5cf6",
    audio: { ...titleAudio, gainDb: -3, fadeIn: 0.6, fadeOut: 1.1, fadeCurve: "logarithmic", eq: { lowGain: 2, lowFreq: 120, midGain: 1, midFreq: 1200, midQ: 1, highGain: 1.5, highFreq: 6500 } },
  });
  // The second audio track is used for an optional accent riser, so users can explore the mixer.
  const riser = makeDemoClip({
    trackId: project.tracks[4].id, kind: "audio", assetId: audioAsset.id, name: "Stem Layer · High", start: 5.8, duration: 2.6, inPoint: 5.8,
    color: "#a78bfa", audio: { ...titleAudio, gainDb: -11, fadeIn: 0.25, fadeOut: 0.4, pan: 35, eq: { lowGain: -12, lowFreq: 250, midGain: 2, midFreq: 2200, midQ: 1.2, highGain: 3, highFreq: 7000 }, reverb: 18 },
  });

  project.clips = [c1, c2, c3, pip, titleClip, lowerClip, captionClip, stemClip, riser];
  project.markers = [
    { id: uid("mk"), time: 0, label: "Sunset", color: "#f59e0b" },
    { id: uid("mk"), time: 3, label: "Coast", color: "#0ea5e9" },
    { id: uid("mk"), time: 6, label: "Violet", color: "#8b5cf6" },
  ];
  const peaks = { [audioAsset.id]: computePeaks(stem) };
  return {
    project,
    assets: [videoAsset, audioAsset],
    buffers: { [audioAsset.id]: stem },
    peaks,
  };
}

/** Generate the complete demo project without any uploaded files. */
export async function createDemoProject(onStage?: (label: string, ratio: number) => void): Promise<DemoResult> {
  onStage?.("Recording procedural 9s film on this device…", 0);
  const { blob, mime } = await recordDemoVideo((r) => onStage?.("Recording procedural 9s film on this device…", r * 0.75));
  const videoUrl = URL.createObjectURL(blob);
  const videoAsset: MediaAsset = {
    id: `demo-video-${uid("a")}`,
    name: "Procedural Demo Film.webm",
    kind: "video",
    mime: mime.split(";")[0] || "video/webm",
    size: blob.size,
    duration: DEMO_SECONDS,
    width: 1280,
    height: 720,
    url: videoUrl,
    hasAudio: false,
    origin: "demo",
    createdAt: Date.now(),
  };
  onStage?.("Synthesizing stereo music stem…", 0.8);
  await new Promise((r) => setTimeout(r, 30));
  const stem = await synthesizeDemoStem(DEMO_SECONDS);
  const wav = audioBufferToWav(stem);
  const audioUrl = URL.createObjectURL(wav);
  const audioAsset: MediaAsset = {
    id: `demo-audio-${uid("a")}`,
    name: "Midnight Drive — Synth Stem.wav",
    kind: "audio",
    mime: "audio/wav",
    size: wav.size,
    duration: stem.duration,
    width: 0,
    height: 0,
    url: audioUrl,
    hasAudio: true,
    origin: "demo",
    createdAt: Date.now(),
  };
  onStage?.("Building multi-track timeline…", 0.95);
  const result = buildDemoProject(videoAsset, audioAsset, stem);
  result.project.tracks[1].height = 56;
  return result;
}

/** Procedural sound effects for the Audio tab. */
export async function createSfxBuffer(kind: string): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const Ctor: typeof OfflineAudioContext | undefined =
    window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Ctor) throw new Error("OfflineAudioContext is not supported.");
  const durations: Record<string, number> = { Whoosh: 1.1, Click: 0.12, "Ambient Pad": 4, Metronome: 0.25, Riser: 2.2, Impact: 1.2, Chime: 1.8, "Sub Drop": 1.6 };
  const duration = durations[kind] ?? 1;
  const ctx = new Ctor(2, Math.floor(duration * sampleRate), sampleRate);
  const out = ctx.createGain();
  out.gain.value = 0.8;
  out.connect(ctx.destination);

  const noiseBuffer = () => {
    const b = ctx.createBuffer(2, ctx.length, sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return b;
  };

  if (kind === "Whoosh") {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(250, 0);
    filter.frequency.exponentialRampToValueAtTime(3800, duration * 0.55);
    filter.frequency.exponentialRampToValueAtTime(300, duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, 0);
    g.gain.exponentialRampToValueAtTime(0.9, duration * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, duration);
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.8, 0);
    pan.pan.linearRampToValueAtTime(0.8, duration);
    src.connect(filter); filter.connect(g); g.connect(pan); pan.connect(out);
    src.start(0);
  } else if (kind === "Click") {
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(1800, 0);
    osc.frequency.exponentialRampToValueAtTime(300, duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.6, 0);
    g.gain.exponentialRampToValueAtTime(0.0001, duration);
    osc.connect(g); g.connect(out);
    osc.start(0); osc.stop(duration);
  } else if (kind === "Ambient Pad") {
    const freqs = [130.81, 196, 329.63, 392, 493.88];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = f;
      osc.detune.value = (i - 2) * 4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.exponentialRampToValueAtTime(0.09 / (1 + i * 0.3), 1.2);
      g.gain.setValueAtTime(0.09 / (1 + i * 0.3), duration - 1.3);
      g.gain.exponentialRampToValueAtTime(0.0001, duration);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.18 + i * 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.035;
      lfo.connect(lfoGain); lfoGain.connect(g.gain);
      osc.connect(g); g.connect(out);
      osc.start(0); osc.stop(duration);
      lfo.start(0); lfo.stop(duration);
    });
  } else if (kind === "Metronome") {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1320, 0);
    osc.frequency.exponentialRampToValueAtTime(880, 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.85, 0);
    g.gain.exponentialRampToValueAtTime(0.0001, 0.2);
    osc.connect(g); g.connect(out);
    osc.start(0); osc.stop(duration);
  } else if (kind === "Riser") {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, 0);
    osc.frequency.exponentialRampToValueAtTime(1400, duration);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(300, 0);
    filter.frequency.exponentialRampToValueAtTime(8000, duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.02, 0);
    g.gain.exponentialRampToValueAtTime(0.5, duration * 0.97);
    g.gain.exponentialRampToValueAtTime(0.0001, duration);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer();
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.01, 0);
    ng.gain.exponentialRampToValueAtTime(0.25, duration);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 1500;
    osc.connect(filter); filter.connect(g); g.connect(out);
    noise.connect(hp); hp.connect(ng); ng.connect(out);
    osc.start(0); osc.stop(duration); noise.start(0); noise.stop(duration);
  } else if (kind === "Impact") {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(170, 0);
    osc.frequency.exponentialRampToValueAtTime(38, 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1, 0);
    g.gain.exponentialRampToValueAtTime(0.0001, duration);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer();
    const nf = ctx.createBiquadFilter();
    nf.type = "lowpass"; nf.frequency.setValueAtTime(3200, 0); nf.frequency.exponentialRampToValueAtTime(120, 0.6);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.5, 0); ng.gain.exponentialRampToValueAtTime(0.0001, 0.8);
    osc.connect(g); g.connect(out);
    noise.connect(nf); nf.connect(ng); ng.connect(out);
    osc.start(0); osc.stop(duration); noise.start(0); noise.stop(0.85);
  } else if (kind === "Chime") {
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t0 = i * 0.09;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.35 / (1 + i * 0.35), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, Math.min(duration, t0 + 1.4));
      osc.connect(g); g.connect(out);
      osc.start(t0); osc.stop(duration);
    });
  } else {
    // Sub Drop
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(120, 0);
    osc.frequency.exponentialRampToValueAtTime(28, duration * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, 0);
    g.gain.exponentialRampToValueAtTime(0.9, 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, duration);
    osc.connect(g); g.connect(out);
    osc.start(0); osc.stop(duration);
  }
  return await ctx.startRendering();
}

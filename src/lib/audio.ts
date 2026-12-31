"use client";

import type { Clip, Project, Track } from "./types";
import { clamp } from "./types";

export const PEAKS_PER_SECOND = 120;

/** Build a peak envelope (max abs amplitude) from an AudioBuffer. */
export function computePeaks(buffer: AudioBuffer, bucketsPerSecond = PEAKS_PER_SECOND): Float32Array {
  const total = Math.max(1, Math.ceil(buffer.duration * bucketsPerSecond));
  const out = new Float32Array(total);
  const samplesPerBucket = buffer.sampleRate / bucketsPerSecond;
  const channels = Math.min(2, buffer.numberOfChannels);
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let b = 0; b < total; b++) {
      const start = Math.floor(b * samplesPerBucket);
      const end = Math.min(data.length, Math.floor((b + 1) * samplesPerBucket));
      let peak = 0;
      const step = Math.max(1, Math.floor((end - start) / 64));
      for (let i = start; i < end; i += step) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
      if (peak > out[b]) out[b] = peak;
    }
  }
  return out;
}

/** Peak amplitude for a time window using the pre-computed peak cache. */
export function peakInWindow(peaks: Float32Array, fromTime: number, toTime: number): number {
  const a = Math.max(0, Math.floor(fromTime * PEAKS_PER_SECOND));
  const b = Math.min(peaks.length, Math.max(a + 1, Math.ceil(toTime * PEAKS_PER_SECOND)));
  if (a >= peaks.length) return 0;
  const step = Math.max(1, Math.floor((b - a) / 24));
  let peak = 0;
  for (let i = a; i < b && i < peaks.length; i += step) {
    if (peaks[i] > peak) peak = peaks[i];
  }
  return peak;
}

export function dbToGain(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

export function isTrackAudible(track: Track, tracks: Track[]): boolean {
  if (track.muted || track.hidden) return false;
  const soloed = tracks.some((t) => t.kind !== "text" && t.solo);
  return !soloed || track.solo;
}

/** Encode an AudioBuffer into a 16-bit PCM WAV blob. */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const channels = Math.min(2, buffer.numberOfChannels);
  const length = buffer.length;
  const sampleRate = buffer.sampleRate;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arr = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arr);
  const writeStr = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  const chans: Float32Array[] = [];
  for (let c = 0; c < channels; c++) chans.push(buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < channels; c++) {
      const s = clamp(chans[c][i], -1, 1);
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arr], { type: "audio/wav" });
}

function makeImpulse(ctx: BaseAudioContext, seconds = 2.4): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buf.getChannelData(c);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * Math.pow(1 - t, 2.4) * (i < 80 ? i / 80 : 1);
    }
  }
  return buf;
}

/** Apply a hard noise gate to a copy of an AudioBuffer (threshold in dBFS). */
export function applyNoiseGate(source: AudioBuffer, thresholdDb: number): AudioBuffer {
  if (thresholdDb <= -90) return source;
  const threshold = Math.pow(10, thresholdDb / 20);
  const out = new AudioBuffer({ length: source.length, numberOfChannels: source.numberOfChannels, sampleRate: source.sampleRate });
  const attack = 0.002;
  const release = 0.08;
  for (let c = 0; c < source.numberOfChannels; c++) {
    const input = source.getChannelData(c);
    const target = out.getChannelData(c);
    let env = 0;
    let gain = 0;
    const aCoef = Math.exp(-1 / (attack * source.sampleRate));
    const rCoef = Math.exp(-1 / (release * source.sampleRate));
    for (let i = 0; i < input.length; i++) {
      const x = input[i];
      env = Math.abs(x) > env ? Math.abs(x) : env * 0.9995;
      const wanted = env >= threshold ? 1 : 0;
      const coef = wanted > gain ? aCoef : rCoef;
      gain = wanted + (gain - wanted) * coef;
      target[i] = x * gain;
    }
  }
  return out;
}

export function reverseBuffer(source: AudioBuffer): AudioBuffer {
  const out = new AudioBuffer({ length: source.length, numberOfChannels: source.numberOfChannels, sampleRate: source.sampleRate });
  for (let c = 0; c < source.numberOfChannels; c++) {
    const input = source.getChannelData(c);
    const target = out.getChannelData(c);
    for (let i = 0, j = input.length - 1; i < input.length; i++, j--) target[i] = input[j];
  }
  return out;
}

interface PlayingClip {
  clipId: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: StereoPannerNode;
  low: BiquadFilterNode;
  mid: BiquadFilterNode;
  high: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  dry: GainNode;
  wet: GainNode;
  clip: Clip;
}

/** Real-time Web Audio graph: sources → 3-band EQ → compressor → reverb send → gain/fades → pan → master → meters. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private meterBuf: Float32Array<ArrayBuffer> | null = null;
  private playing: PlayingClip[] = [];
  private startCtxTime = 0;
  private startTimelineTime = 0;
  private impulse: AudioBuffer | null = null;
  private active = false;

  ensureContext(): AudioContext {
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error("Web Audio API is not supported in this browser.");
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 1;
      const splitter = ctx.createChannelSplitter(2);
      this.analyserL = ctx.createAnalyser();
      this.analyserR = ctx.createAnalyser();
      this.analyserL.fftSize = 1024;
      this.analyserR.fftSize = 1024;
      this.master.connect(splitter);
      splitter.connect(this.analyserL, 0);
      splitter.connect(this.analyserR, 1);
      this.master.connect(ctx.destination);
      this.meterBuf = new Float32Array(new ArrayBuffer(1024 * 4));
      this.impulse = makeImpulse(ctx);
    }
    return this.ctx;
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  get isPlaying(): boolean {
    return this.active;
  }

  async resume(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") await ctx.resume();
  }

  private makeSourceBuffer(buffer: AudioBuffer, clip: Clip): AudioBuffer {
    let out = buffer;
    if (clip.reverse) out = reverseBuffer(out);
    if (clip.audio.gateDb > -90) out = applyNoiseGate(out, clip.audio.gateDb);
    return out;
  }

  async play(
    project: Project,
    buffers: Record<string, AudioBuffer>,
    fromTime: number,
    getAssetDuration: (assetId: string | undefined) => number,
  ): Promise<void> {
    const ctx = await this.ensureContext();
    if (ctx.state === "suspended") await ctx.resume();
    this.stop();
    this.active = true;
    this.startCtxTime = ctx.currentTime + 0.04;
    this.startTimelineTime = fromTime;
    const now = this.startCtxTime;
    const tracks = new Map(project.tracks.map((t) => [t.id, t]));
    for (const clip of project.clips) {
      if (clip.kind !== "audio" && clip.kind !== "video") continue;
      if (clip.kind === "video" && clip.freezeAt != null) continue;
      const track = tracks.get(clip.trackId);
      if (!track || !isTrackAudible(track, project.tracks)) continue;
      const buffer = clip.assetId ? buffers[clip.assetId] : undefined;
      if (!buffer) continue;
      const clipEnd = clip.start + clip.duration;
      if (clipEnd <= fromTime + 0.001) continue;
      const when = now + Math.max(0, clip.start - fromTime);
      const timelineOffset = Math.max(0, fromTime - clip.start);
      const sourceOffset = clamp(clip.inPoint + timelineOffset * clip.speed, 0, buffer.duration);
      const timelineRemaining = clipEnd - Math.max(fromTime, clip.start);
      const sourceRemaining = timelineRemaining * clip.speed;
      if (sourceRemaining <= 0.01) continue;
      // For video assets we use the decoded audio buffer duration when the asset duration is missing.
      void getAssetDuration;

      const srcBuffer = this.makeSourceBuffer(buffer, clip);
      const source = ctx.createBufferSource();
      source.buffer = srcBuffer;
      source.playbackRate.value = clamp(clip.speed * clip.audio.pitchRate, 0.0625, 16);

      const low = ctx.createBiquadFilter();
      low.type = "lowshelf";
      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      const high = ctx.createBiquadFilter();
      high.type = "highshelf";
      const comp = ctx.createDynamicsCompressor();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();

      // Dry / reverb parallel split.
      source.connect(low);
      low.connect(mid);
      mid.connect(high);
      high.connect(comp);
      comp.connect(dry);
      comp.connect(wet);
      if (this.impulse) {
        const convolver = ctx.createConvolver();
        convolver.buffer = this.impulse;
        wet.connect(convolver);
        convolver.connect(gain);
      }
      dry.connect(gain);
      gain.connect(panner);
      panner.connect(this.master as GainNode);

      this.applyStaticParams(clip, { low, mid, high, comp, panner, dry, wet });

      // Volume and fades.
      const base = dbToGain(clip.audio.gainDb);
      const clipStartInFuture = fromTime <= clip.start;
      const fadeIn = Math.max(0, Math.min(clip.audio.fadeIn, clip.duration));
      const fadeOut = Math.max(0, Math.min(clip.audio.fadeOut, clip.duration));
      if (fadeIn > 0.005 && clipStartInFuture) {
        gain.gain.setValueAtTime(0.0001, when);
        if (clip.audio.fadeCurve === "logarithmic") gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, base), when + fadeIn);
        else gain.gain.linearRampToValueAtTime(base, when + fadeIn);
      } else {
        gain.gain.setValueAtTime(base, when);
      }
      if (fadeOut > 0.005) {
        const fadeStart = when + Math.max(0, timelineRemaining - fadeOut);
        gain.gain.setValueAtTime(base, fadeStart);
        if (clip.audio.fadeCurve === "logarithmic") gain.gain.exponentialRampToValueAtTime(0.0001, when + timelineRemaining);
        else gain.gain.linearRampToValueAtTime(0.0001, when + timelineRemaining);
      }

      try {
        source.start(when, sourceOffset, Math.min(sourceRemaining, srcBuffer.duration - sourceOffset));
      } catch {
        continue;
      }
      this.playing.push({ clipId: clip.id, source, gain, panner, low, mid, high, comp, dry, wet, clip });
    }
  }

  private applyStaticParams(
    clip: Clip,
    nodes: Pick<PlayingClip, "low" | "mid" | "high" | "comp" | "panner" | "dry" | "wet">,
  ): void {
    const { eq, compressor, reverb, pan } = clip.audio;
    nodes.low.frequency.value = clamp(eq.lowFreq, 40, 20000);
    nodes.low.gain.value = clamp(eq.lowGain, -24, 24);
    nodes.mid.frequency.value = clamp(eq.midFreq, 40, 20000);
    nodes.mid.Q.value = clamp(eq.midQ, 0.1, 18);
    nodes.mid.gain.value = clamp(eq.midGain, -24, 24);
    nodes.high.frequency.value = clamp(eq.highFreq, 40, 20000);
    nodes.high.gain.value = clamp(eq.highGain, -24, 24);
    nodes.comp.threshold.value = clamp(compressor.threshold, -100, 0);
    nodes.comp.ratio.value = clamp(compressor.ratio, 1, 20);
    nodes.comp.attack.value = clamp(compressor.attack, 0, 1);
    nodes.comp.release.value = clamp(compressor.release, 0, 1);
    nodes.comp.knee.value = clamp(compressor.knee, 0, 40);
    nodes.panner.pan.value = clamp(pan / 100, -1, 1);
    const wet = compressor.enabled || reverb > 0 ? clamp(reverb / 100, 0, 1) : 0;
    nodes.wet.gain.value = wet;
    nodes.dry.gain.value = wet > 0 ? 1 - wet * 0.45 : 1;
  }

  /** Live-update continuous parameters for all playing clips (called while the inspector changes). */
  updateClips(clips: Clip[]): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const byId = new Map(clips.map((c) => [c.id, c]));
    for (const p of this.playing) {
      const latest = byId.get(p.clipId);
      if (!latest) continue;
      const t = ctx.currentTime;
      const a = latest.audio;
      p.low.gain.setTargetAtTime(clamp(a.eq.lowGain, -24, 24), t, 0.02);
      p.mid.gain.setTargetAtTime(clamp(a.eq.midGain, -24, 24), t, 0.02);
      p.mid.frequency.setTargetAtTime(clamp(a.eq.midFreq, 40, 20000), t, 0.02);
      p.mid.Q.setTargetAtTime(clamp(a.eq.midQ, 0.1, 18), t, 0.02);
      p.high.gain.setTargetAtTime(clamp(a.eq.highGain, -24, 24), t, 0.02);
      p.comp.threshold.setTargetAtTime(clamp(a.compressor.threshold, -100, 0), t, 0.02);
      p.comp.ratio.setTargetAtTime(clamp(a.compressor.ratio, 1, 20), t, 0.02);
      p.panner.pan.setTargetAtTime(clamp(a.pan / 100, -1, 1), t, 0.02);
      const wet = clamp(a.reverb / 100, 0, 1);
      p.wet.gain.setTargetAtTime(wet, t, 0.02);
      p.dry.gain.setTargetAtTime(wet > 0 ? 1 - wet * 0.45 : 1, t, 0.02);
      if (a.gainDb <= -60) p.gain.gain.setTargetAtTime(0.0001, t, 0.02);
      else p.gain.gain.setTargetAtTime(dbToGain(a.gainDb), t, 0.02);
    }
  }

  stop(): void {
    this.active = false;
    for (const p of this.playing) {
      try {
        p.source.stop();
      } catch {
        // Source may already have ended.
      }
      try {
        p.source.disconnect();
        p.gain.disconnect();
        p.panner.disconnect();
      } catch {
        // Ignore disconnected nodes.
      }
    }
    this.playing = [];
  }

  /** Requested timeline position -> context time anchor (used by the transport loop). */
  timelineTimeNow(): number | null {
    if (!this.active || !this.ctx) return null;
    return this.startTimelineTime + Math.max(0, this.ctx.currentTime - this.startCtxTime);
  }

  getStartCtxTime(): number {
    return this.startCtxTime;
  }

  getStartTimelineTime(): number {
    return this.startTimelineTime;
  }

  /** Stereo peak meters in dBFS. */
  getMeters(): [number, number] {
    if (!this.analyserL || !this.analyserR || !this.meterBuf) return [-90, -90];
    const read = (analyser: AnalyserNode): number => {
      analyser.getFloatTimeDomainData(this.meterBuf as Float32Array<ArrayBuffer>);
      let sum = 0;
      let peak = 0;
      for (let i = 0; i < this.meterBuf!.length; i++) {
        const v = this.meterBuf![i];
        sum += v * v;
        if (Math.abs(v) > peak) peak = Math.abs(v);
      }
      const rms = Math.sqrt(sum / this.meterBuf!.length);
      const mixed = Math.max(rms, peak * 0.6);
      return mixed > 0.00001 ? 20 * Math.log10(mixed) : -90;
    };
    return [read(this.analyserL), read(this.analyserR)];
  }

  /** Decode an audio file (or the audio track of a video file) using a temporary offline context. */
  async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    return await ctx.decodeAudioData(data.slice(0));
  }

  async previewBuffer(buffer: AudioBuffer, gainDb = 0): Promise<void> {
    const ctx = await this.ensureContext();
    if (ctx.state === "suspended") await ctx.resume();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = dbToGain(gainDb);
    src.connect(g);
    g.connect(this.master as GainNode);
    src.start();
  }
}

let engineSingleton: AudioEngine | null = null;
export function getAudioEngine(): AudioEngine {
  if (!engineSingleton) engineSingleton = new AudioEngine();
  return engineSingleton;
}

/** Detect silent regions using a fast Float32Array RMS scan. Returns ranges in seconds. */
export function detectSilence(
  buffer: AudioBuffer,
  thresholdDb = -38,
  minSilence = 0.35,
  padding = 0.08,
): { start: number; end: number }[] {
  const threshold = Math.pow(10, thresholdDb / 20);
  const win = Math.max(1, Math.floor(buffer.sampleRate * 0.02));
  const data = buffer.getChannelData(0);
  const data2 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : data;
  const windows: boolean[] = [];
  for (let i = 0; i < data.length; i += win) {
    let sum = 0;
    let count = 0;
    for (let j = i; j < Math.min(data.length, i + win); j += 2) {
      sum += data[j] * data[j] + data2[j] * data2[j];
      count += 2;
    }
    windows.push(Math.sqrt(sum / Math.max(1, count)) < threshold);
  }
  const secondsPerWindow = win / buffer.sampleRate;
  const regions: { start: number; end: number }[] = [];
  let runStart = -1;
  for (let i = 0; i <= windows.length; i++) {
    const silent = i < windows.length ? windows[i] : false;
    if (silent && runStart < 0) runStart = i;
    if (!silent && runStart >= 0) {
      const start = Math.max(0, runStart * secondsPerWindow - padding);
      const end = Math.min(buffer.duration, i * secondsPerWindow + padding);
      if (end - start >= minSilence) regions.push({ start, end });
      runStart = -1;
    }
  }
  return regions;
}

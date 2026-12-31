"use client";

import { WebGLRenderer } from "./renderer";
import { sourceTimeAt } from "./keyframes";
import { applyNoiseGate, dbToGain, isTrackAudible, reverseBuffer } from "./audio";
import { clamp, type ExportOptions, type MediaAsset, type Project } from "./types";

export interface ExportProgress {
  stage: string;
  ratio: number;
  detail?: string;
}

export interface ExportResult {
  blob: Blob;
  fileName: string;
  mime: string;
  bytes: number;
  encoder: string;
}

interface Pending {
  resolve: (value: never) => void;
  reject: (reason: Error) => void;
}

/** Small promise wrapper around the dedicated export worker. */
class ExportWorkerClient {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  /** Live FFmpeg encode progress (0..1) reported by the worker while a command runs. */
  onEncodeProgress: ((ratio: number) => void) | null = null;

  constructor() {
    this.worker = new Worker(new URL("../workers/export.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (event: MessageEvent) => {
      const msg = event.data as { type: string; id: number; [key: string]: unknown };
      if (msg.type === "encprogress") {
        this.onEncodeProgress?.(Number(msg.ratio) || 0);
        return;
      }
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      if (msg.type === "error") {
        this.pending.delete(msg.id);
        entry.reject(new Error(String(msg.message ?? "Export worker error.")));
        return;
      }
      if (msg.type === "file") {
        this.pending.delete(msg.id);
        entry.resolve(new Uint8Array(msg.data as ArrayBuffer) as never);
        return;
      }
      this.pending.delete(msg.id);
      entry.resolve(msg as never);
    };
    this.worker.onerror = (event) => {
      const error = new Error(event.message || "The export worker crashed.");
      for (const entry of this.pending.values()) entry.reject(error);
      this.pending.clear();
    };
  }

  private call<T>(msg: Record<string, unknown>, transfer?: Transferable[]): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (value: never) => void, reject });
      this.worker.postMessage({ ...msg, id }, transfer ?? []);
    });
  }

  async init(timeoutMs = 180000): Promise<string> {
    // A worker that fails to boot (for example a blocked CDN) never answers, so bound the wait.
    let timer = 0;
    try {
      const res = await Promise.race([
        this.call<{ mode: string }>({ type: "init" }),
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(
            () => reject(new Error("The FFmpeg engine did not start in time. Check your connection and try again.")),
            timeoutMs,
          );
        }),
      ]);
      return res.mode;
    } finally {
      window.clearTimeout(timer);
    }
  }

  async write(path: string, data: Uint8Array): Promise<void> {
    const copy = data.slice().buffer;
    await this.call({ type: "write", path, data: copy }, [copy]);
  }

  async exec(args: string[], timeout?: number): Promise<{ code: number; logs: string }> {
    return await this.call<{ code: number; logs: string }>({ type: "exec", args, timeout });
  }

  async read(path: string): Promise<Uint8Array> {
    return await this.call<Uint8Array>({ type: "read", path });
  }

  async remove(path: string): Promise<void> {
    await this.call({ type: "delete", path });
  }

  dispose(): void {
    try {
      this.worker.terminate();
    } catch {
      // ignore
    }
  }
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

function offlineCtor(): typeof OfflineAudioContext {
  const Ctor: typeof OfflineAudioContext | undefined =
    window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Ctor) throw new Error("OfflineAudioContext is not supported in this browser.");
  return Ctor;
}

/** Render the complete timeline audio (all audible tracks, EQ, compression, reverb, fades, speed, gate) offline. */
export async function renderMixdown(
  project: Project,
  buffers: Record<string, AudioBuffer>,
  duration: number,
  sampleRate = 48000,
): Promise<AudioBuffer> {
  const Ctor = offlineCtor();
  const ctx = new Ctor(2, Math.max(1, Math.ceil(duration * sampleRate)), sampleRate);
  const master = ctx.createGain();
  master.gain.value = 0.9;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2.5;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  master.connect(limiter);
  limiter.connect(ctx.destination);
  const impulse = makeImpulse(ctx);
  const tracks = new Map(project.tracks.map((t) => [t.id, t]));

  for (const clip of project.clips) {
    if (clip.kind !== "audio" && clip.kind !== "video") continue;
    if (clip.kind === "video" && clip.freezeAt != null) continue;
    const track = tracks.get(clip.trackId);
    if (!track || !isTrackAudible(track, project.tracks)) continue;
    const buffer = clip.assetId ? buffers[clip.assetId] : undefined;
    if (!buffer) continue;
    if (clip.start >= duration) continue;
    const playDur = Math.min(clip.duration, duration - clip.start);
    if (playDur <= 0.005) continue;

    let srcBuffer = buffer;
    if (clip.reverse) srcBuffer = reverseBuffer(srcBuffer);
    if (clip.audio.gateDb > -90) srcBuffer = applyNoiseGate(srcBuffer, clip.audio.gateDb);

    const source = ctx.createBufferSource();
    source.buffer = srcBuffer;
    const speed = clamp(clip.speed * clip.audio.pitchRate, 0.0625, 16);
    source.playbackRate.value = speed;
    const sourceOffset = clamp(clip.inPoint, 0, Math.max(0, srcBuffer.duration - 0.01));
    const sourceSpan = Math.min(Math.max(0.001, playDur * speed), Math.max(0.001, srcBuffer.duration - sourceOffset));
    if (sourceSpan <= 0.01) continue;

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

    const a = clip.audio;
    low.frequency.value = clamp(a.eq.lowFreq, 40, 20000);
    low.gain.value = clamp(a.eq.lowGain, -24, 24);
    mid.frequency.value = clamp(a.eq.midFreq, 40, 20000);
    mid.Q.value = clamp(a.eq.midQ, 0.1, 18);
    mid.gain.value = clamp(a.eq.midGain, -24, 24);
    high.frequency.value = clamp(a.eq.highFreq, 40, 20000);
    high.gain.value = clamp(a.eq.highGain, -24, 24);
    comp.threshold.value = clamp(a.compressor.threshold, -100, 0);
    comp.ratio.value = clamp(a.compressor.ratio, 1, 20);
    comp.attack.value = clamp(a.compressor.attack, 0, 1);
    comp.release.value = clamp(a.compressor.release, 0, 1);
    comp.knee.value = clamp(a.compressor.knee, 0, 40);
    panner.pan.value = clamp(a.pan / 100, -1, 1);
    const wetAmt = clamp(a.reverb / 100, 0, 1);
    wet.gain.value = wetAmt;
    dry.gain.value = 1 - wetAmt * 0.45;

    source.connect(low);
    low.connect(mid);
    mid.connect(high);
    high.connect(comp);
    comp.connect(dry);
    if (wetAmt > 0) {
      const convolver = ctx.createConvolver();
      convolver.buffer = impulse;
      comp.connect(convolver);
      convolver.connect(wet);
    }
    dry.connect(gain);
    if (wetAmt > 0) wet.connect(gain);
    gain.connect(panner);
    panner.connect(master);

    const when = clip.start;
    const base = a.gainDb <= -60 ? 0.0001 : dbToGain(a.gainDb);
    const audibleDur = sourceSpan / speed;
    const fadeIn = Math.max(0, Math.min(a.fadeIn, audibleDur));
    const fadeOut = Math.max(0, Math.min(a.fadeOut, audibleDur));
    gain.gain.cancelScheduledValues(0);
    if (fadeIn > 0.005) {
      gain.gain.setValueAtTime(0.0001, when);
      if (a.fadeCurve === "logarithmic") gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, base), when + fadeIn);
      else gain.gain.linearRampToValueAtTime(base, when + fadeIn);
    } else {
      gain.gain.setValueAtTime(base, when);
    }
    if (fadeOut > 0.005) {
      const fadeStart = when + Math.max(0, audibleDur - fadeOut);
      gain.gain.setValueAtTime(base, fadeStart);
      if (a.fadeCurve === "logarithmic") gain.gain.exponentialRampToValueAtTime(0.0001, when + audibleDur);
      else gain.gain.linearRampToValueAtTime(0.0001, when + audibleDur);
    }
    try {
      source.start(when, sourceOffset, sourceSpan);
    } catch {
      // Skip a clip that cannot be scheduled.
    }
  }
  return await ctx.startRendering();
}

export function resolutionSize(project: Project, resolution: ExportOptions["resolution"]): { width: number; height: number } {
  const aspect = project.width / Math.max(1, project.height);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const targets: Record<string, number> = { "720p": 720, "1080p": 1080, "1440p": 1440, "4k": 2160 };
  if (resolution === "source") return { width: even(project.width), height: even(project.height) };
  const target = targets[resolution] ?? 1080;
  if (project.width >= project.height) return { width: even(target * aspect), height: even(target) };
  return { width: even(target), height: even(target / aspect) };
}

function safeName(name: string): string {
  const base = name.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim();
  return base || "vespercut-export";
}

export function fileNameFor(template: string, projectTitle: string, format: string): string {
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const rendered = (template || "{project}-{date}")
    .replace(/\{project\}/g, projectTitle)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, `${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`);
  const base = safeName(rendered).replace(/\.(mp4|webm|mov|gif|wav|mp3)$/i, "");
  return `${base}.${format}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitForEvent(target: EventTarget, event: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      target.removeEventListener(event, finish);
      resolve();
    };
    target.addEventListener(event, finish, { once: true });
    setTimeout(finish, timeoutMs);
  });
}

async function prepareVideos(project: Project, assets: MediaAsset[], renderer: WebGLRenderer): Promise<Map<string, HTMLVideoElement>> {
  const map = new Map<string, HTMLVideoElement>();
  const byId = new Map(assets.map((a) => [a.id, a]));
  for (const clip of project.clips) {
    if (clip.kind !== "video" || !clip.assetId) continue;
    const asset = byId.get(clip.assetId);
    if (!asset) continue;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.crossOrigin = "anonymous";
    // Detached media elements often delay `seeked`, which stalls frame-by-frame export.
    // Keep each element off-screen but in the document while it is being sampled.
    video.style.cssText = "position:fixed;left:-10000px;top:-10000px;width:2px;height:2px;opacity:0;pointer-events:none;";
    document.body.appendChild(video);
    video.src = asset.url;
    await waitForEvent(video, "loadedmetadata", 8000);
    if (video.readyState < 2) await waitForEvent(video, "loadeddata", 5000);
    renderer.setVideo(clip.id, video);
    map.set(clip.id, video);
  }
  return map;
}

async function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  const target = Math.max(0, Number.isFinite(video.duration) && video.duration > 0 ? Math.min(video.duration - 0.001, time) : time);
  if (Math.abs(video.currentTime - target) < 0.008 && video.readyState >= 2) return;
  const done = waitForEvent(video, "seeked", 1500);
  try {
    video.currentTime = target;
  } catch {
    return;
  }
  await done;
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.92): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not encode a rendered frame."));
          return;
        }
        blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf))).catch(reject);
      },
      "image/jpeg",
      quality,
    );
  });
}

export interface ExportRequest {
  project: Project;
  assets: MediaAsset[];
  buffers: Record<string, AudioBuffer>;
  options: ExportOptions;
  template: string;
  onProgress?: (progress: ExportProgress) => void;
  shouldCancel?: () => boolean;
}

/** Full local export: offline audio mixdown, frame rendering through WebGL2, and FFmpeg.wasm encoding in a worker. */
export async function exportProject(req: ExportRequest): Promise<ExportResult> {
  const { project, assets, buffers, options, onProgress } = req;
  const progress = (stage: string, ratio: number, detail?: string) => onProgress?.({ stage, ratio: clamp(ratio, 0, 1), detail });
  const cancelled = () => Boolean(req.shouldCancel?.());
  const isAudioOnly = options.format === "wav" || options.format === "mp3";
  const isGif = options.format === "gif";
  const duration = Math.max(0.2, project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0) || project.duration);
  const outSize = resolutionSize(project, options.resolution);
  // Cap rendered frame size at 1920 px on the long edge; FFmpeg upscales if a larger output was requested.
  const capScale = Math.min(1, 1920 / Math.max(outSize.width, outSize.height));
  let renderW = Math.max(2, Math.round((outSize.width * capScale) / 2) * 2);
  let renderH = Math.max(2, Math.round((outSize.height * capScale) / 2) * 2);
  if (isGif) {
    const gifScale = Math.min(1, 640 / Math.max(renderW, renderH));
    renderW = Math.max(2, Math.round((renderW * gifScale) / 2) * 2);
    renderH = Math.max(2, Math.round((renderH * gifScale) / 2) * 2);
  }

  progress("Starting local encoder", 0.01);
  const client = new ExportWorkerClient();
  let mode = "single-thread";
  client.onEncodeProgress = (ratio) => {
    if (cancelled()) return;
    progress("Encoding your file locally", 0.72 + clamp(ratio, 0, 1) * 0.23, mode === "multi-thread" ? "FFmpeg multi-thread core" : "FFmpeg single-thread core");
  };
  let renderer: WebGLRenderer | null = null;
  let canvas: HTMLCanvasElement | null = null;
  const written: string[] = [];
  let videoEls: Map<string, HTMLVideoElement> | null = null;
  try {
    try {
      mode = await client.init();
    } catch (err) {
      throw new Error(
        `Could not load the local encoder. ${err instanceof Error ? err.message : "Check your connection."} The first export downloads the FFmpeg engine to your browser cache.`,
      );
    }
    if (cancelled()) throw new Error("Export cancelled.");
    progress("Rendering audio mixdown", 0.04, mode === "multi-thread" ? "FFmpeg multi-thread core" : "FFmpeg single-thread core");

    const mix = isAudioOnly || !isGif ? await renderMixdown(project, buffers, duration) : null;
    if (mix) {
      const { audioBufferToWav } = await import("./audio");
      const wav = audioBufferToWav(mix);
      await client.write("audio.wav", new Uint8Array(await wav.arrayBuffer()));
      written.push("audio.wav");
    }
    if (cancelled()) throw new Error("Export cancelled.");

    let frames = 0;
    let fps: number = options.fps;

    if (!isAudioOnly) {
      progress("Rendering frames in your browser", 0.08);
      canvas = document.createElement("canvas");
      canvas.width = renderW;
      canvas.height = renderH;
      renderer = new WebGLRenderer(canvas);
      const els = await prepareVideos(project, assets, renderer);
      videoEls = els;

      const effectiveFps = isGif ? Math.min(options.fps, 24) : options.fps;
      fps = effectiveFps;
      frames = Math.max(1, Math.ceil(duration * fps));
      const assetDur = new Map(assets.map((a) => [a.id, a.duration]));
      const step = (i: number) => i / frames;
      for (let i = 0; i < frames; i++) {
        if (cancelled()) throw new Error("Export cancelled.");
        const t = i / fps;
        // Seek every visible video clip in parallel so frame time is not multiplied by clip count.
        await Promise.all(
          project.clips.map(async (clip) => {
            if (clip.kind !== "video" || !clip.assetId) return;
            if (t < clip.start - 1e-6 || t >= clip.start + clip.duration + 1e-6) return;
            const v = els.get(clip.id);
            if (!v) return;
            const st = sourceTimeAt(clip, clamp(t - clip.start, 0, clip.duration), assetDur.get(clip.assetId) ?? clip.duration);
            await seekVideo(v, st);
          }),
        );
        renderer.renderFrame(project, t, assets, { width: renderW, height: renderH });
        const jpeg = await canvasToJpeg(canvas, isGif ? 0.94 : 0.92);
        const name = `f_${String(i).padStart(6, "0")}.jpg`;
        await client.write(name, jpeg);
        written.push(name);
        if (i % 3 === 0 || i === frames - 1) {
          progress("Rendering frames in your browser", 0.08 + step(i + 1) * 0.62, `Frame ${i + 1} of ${frames}`);
          await sleep(0);
        }
      }
      renderer.dispose();
      renderer = null;
      canvas.width = 1;
      canvas.height = 1;
      canvas = null;
    }

    if (cancelled()) throw new Error("Export cancelled.");
    progress("Encoding your file locally", isAudioOnly ? 0.15 : 0.72, mode === "multi-thread" ? "FFmpeg multi-thread core" : "FFmpeg single-thread core");

    const crf = Math.round(clamp(options.crf, 0, 51));
    const args: string[] = ["-y", "-hide_banner", "-loglevel", "error"];
    const outName = `output.${options.format}`;
    let mime = "video/mp4";

    if (isAudioOnly) {
      args.push("-i", "audio.wav");
      if (options.format === "wav") {
        args.push("-c:a", "pcm_s16le", "-ar", "48000", outName);
        mime = "audio/wav";
      } else {
        args.push("-c:a", "libmp3lame", "-b:a", "320k", "-ar", "44100", outName);
        mime = "audio/mpeg";
      }
    } else if (isGif) {
      const palette = `fps=${fps},scale=${outSize.width}:${outSize.height}:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle`;
      args.push("-framerate", String(fps), "-i", "f_%06d.jpg", "-filter_threads", "1", "-vf", palette, "-loop", "0", outName);
      mime = "image/gif";
    } else {
      args.push("-framerate", String(fps), "-i", "f_%06d.jpg", "-i", "audio.wav");
      const scale = `scale=${outSize.width}:${outSize.height}:flags=lanczos`;
      // The multi-thread FFmpeg core hangs when x264 or the filter graph picks more threads than its
      // pthread pool holds, so cap threads as output options (after the inputs) for every video format.
      const threads = ["-filter_threads", "1", "-threads", "4"];
      if (options.format === "mp4") {
        args.push(...threads, "-vf", `${scale},format=yuv420p`, "-c:v", "libx264", "-preset", "veryfast", "-crf", String(crf), "-x264-params", "lookahead_threads=1", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", outName);
        mime = "video/mp4";
      } else if (options.format === "webm") {
        args.push(...threads, "-vf", scale, "-c:v", "libvpx-vp9", "-crf", String(crf), "-b:v", "0", "-deadline", "good", "-cpu-used", "5", "-row-mt", "1", "-c:a", "libopus", "-b:a", "160k", "-shortest", outName);
        mime = "video/webm";
      } else {
        args.push(...threads, "-vf", `${scale},format=yuv420p`, "-c:v", "libx264", "-preset", "veryfast", "-crf", String(crf), "-x264-params", "lookahead_threads=1", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", outName);
        mime = "video/quicktime";
      }
    }

    const result = await client.exec(args);
    if (result.code !== 0) {
      throw new Error(`The encoder could not finish this export.${result.logs ? ` ${result.logs.split("\n").slice(-2).join(" ")}` : ""}`);
    }
    progress("Packaging your file", 0.96);
    const data = await client.read(outName);
    const blob = new Blob([data.buffer as ArrayBuffer], { type: mime });
    const fileName = fileNameFor(req.template, req.options.fileName || project.title, options.format);
    progress("Export complete", 1);
    return { blob, fileName, mime, bytes: blob.size, encoder: mode };
  } finally {
    if (videoEls) {
      for (const video of videoEls.values()) {
        try {
          video.pause();
          video.removeAttribute("src");
          video.load();
          video.remove();
        } catch {
          // The element may already be gone.
        }
      }
      videoEls = null;
    }
    if (renderer) {
      try {
        renderer.dispose();
      } catch {
        // ignore
      }
    }
    if (written.length > 0) {
      // Fire-and-forget cleanup of the encoder's in-memory file system.
      for (const path of written) {
        client.remove(path).catch(() => undefined);
      }
    }
    setTimeout(() => client.dispose(), 1500);
  }
}

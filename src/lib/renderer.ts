"use client";

import {
  COMPOSITE_FRAGMENT,
  LAYER_FRAGMENT,
  PRESENT_FRAGMENT,
  TRANSITION_FRAGMENT_FINAL,
  TRANSITION_INDEX,
  VERTEX_SHADER,
} from "./glsl";
import { flashAt, keyframedGrade, keyframedOpacity, keyframedTransform, sourceTimeAt } from "./keyframes";
import { EFFECT_SHADER_INDEX } from "./presets";
import { drawTextLayer } from "./textRender";
import type { Clip, MediaAsset, Project } from "./types";
import { parseHex } from "./utils";

interface Fbo {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

interface ProgramInfo {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation | null>;
}

const MODE_INDEX: Record<string, number> = { normal: 0, multiply: 1, screen: 2, overlay: 3, add: 4 };

export interface RenderOptions {
  width?: number;
  height?: number;
  background?: [number, number, number];
}

export class WebGLRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  private programs: Record<"layer" | "composite" | "present" | "transition", ProgramInfo>;
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private width = 0;
  private height = 0;
  private layerFbo: Fbo | null = null;
  private stageA: Fbo | null = null;
  private stageB: Fbo | null = null;
  private transA: Fbo | null = null;
  private transB: Fbo | null = null;
  private videos = new Map<string, HTMLVideoElement>();
  private imageEls = new Map<string, HTMLImageElement>();
  private assetTextures = new Map<string, WebGLTexture>();
  private textCache = new Map<string, { tex: WebGLTexture; canvas: HTMLCanvasElement; key: string }>();
  private assets = new Map<string, MediaAsset>();
  private startTime = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL2 is not available in this browser.");
    this.gl = gl;
    this.programs = {
      layer: this.createProgram(LAYER_FRAGMENT),
      composite: this.createProgram(COMPOSITE_FRAGMENT),
      present: this.createProgram(PRESENT_FRAGMENT),
      transition: this.createProgram(TRANSITION_FRAGMENT_FINAL),
    };
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) throw new Error("Could not create WebGL buffers.");
    this.vao = vao;
    this.vbo = vbo;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    for (const info of Object.values(this.programs)) {
      const loc = gl.getAttribLocation(info.program, "aPos");
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      }
    }
    gl.bindVertexArray(null);
    this.startTime = performance.now();
  }

  private compile(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Could not create shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? "unknown shader error";
      gl.deleteShader(shader);
      throw new Error(`Shader compile failed: ${log}`);
    }
    return shader;
  }

  private createProgram(fragmentSource: string): ProgramInfo {
    const gl = this.gl;
    const vs = this.compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = this.compile(gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    if (!program) throw new Error("Could not create WebGL program.");
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? "unknown link error";
      throw new Error(`Shader link failed: ${log}`);
    }
    const uniforms = new Map<string, WebGLUniformLocation | null>();
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      if (info) {
        const name = info.name.replace(/\[0\]$/, "");
        uniforms.set(name, gl.getUniformLocation(program, name));
      }
    }
    return { program, uniforms };
  }

  private u(info: ProgramInfo, name: string): WebGLUniformLocation | null {
    return info.uniforms.get(name) ?? null;
  }

  private createFbo(w: number, h: number): Fbo {
    const gl = this.gl;
    const fb = gl.createFramebuffer();
    const tex = gl.createTexture();
    if (!fb || !tex) throw new Error("Could not create framebuffer.");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex, w, h };
  }

  private destroyFbo(fbo: Fbo | null): void {
    if (!fbo) return;
    this.gl.deleteFramebuffer(fbo.fb);
    this.gl.deleteTexture(fbo.tex);
  }

  private ensureSize(w: number, h: number): void {
    if (w === this.width && h === this.height && this.layerFbo) return;
    const gl = this.gl;
    for (const fbo of [this.layerFbo, this.stageA, this.stageB, this.transA, this.transB]) this.destroyFbo(fbo);
    this.width = w;
    this.height = h;
    this.layerFbo = this.createFbo(w, h);
    this.stageA = this.createFbo(w, h);
    this.stageB = this.createFbo(w, h);
    this.transA = this.createFbo(w, h);
    this.transB = this.createFbo(w, h);
    for (const tex of this.assetTextures.values()) gl.deleteTexture(tex);
    this.assetTextures.clear();
    for (const entry of this.textCache.values()) {
      gl.deleteTexture(entry.tex);
      entry.tex = this.makeTexture();
      entry.key = "";
    }
  }

  private makeTexture(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error("Could not create texture.");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /** Register the hidden video element that feeds a video clip (key = clip id). */
  setVideo(clipId: string, video: HTMLVideoElement | null): void {
    if (video) this.videos.set(clipId, video);
    else this.videos.delete(clipId);
  }

  private getAssetTexture(asset: MediaAsset, clipKey: string): WebGLTexture | null {
    const gl = this.gl;
    // Videos are keyed by clip id so two clips of the same asset (main + PiP, or a transition) never share a frame.
    const mapKey = asset.kind === "video" ? clipKey : asset.id;
    let tex = this.assetTextures.get(mapKey);
    if (!tex) {
      tex = this.makeTexture();
      this.assetTextures.set(mapKey, tex);
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    if (asset.kind === "video") {
      const video = this.videos.get(clipKey);
      if (!video || video.readyState < 2 || video.videoWidth === 0) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        return null;
      }
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      } catch {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        return null;
      }
    } else if (asset.kind === "image") {
      let img = this.imageEls.get(asset.id);
      if (!img) {
        img = new Image();
        img.crossOrigin = "anonymous";
        img.src = asset.url;
        this.imageEls.set(asset.id, img);
      }
      if (!img.complete || img.naturalWidth === 0) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        return null;
      }
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      } catch {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        return null;
      }
    } else {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      return null;
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    return tex;
  }

  private getTextTexture(clip: Clip): { tex: WebGLTexture; aspect: number } | null {
    if (!clip.text) return null;
    const gl = this.gl;
    const aspect = this.width / Math.max(1, this.height);
    const tw = 1024;
    const th = Math.max(64, Math.round(tw / aspect));
    const local = this.currentLocalTime;
    const animated = Boolean(clip.text.typewriter || clip.text.karaoke);
    const key = `${JSON.stringify(clip.text)}|${tw}x${th}|${animated ? local.toFixed(3) : "static"}`;
    // Include flash/keyframe-independent style only; opacity and transforms live in uniforms.
    let entry = this.textCache.get(clip.id);
    if (!entry) {
      const canvas = document.createElement("canvas");
      canvas.width = tw;
      canvas.height = th;
      entry = { tex: this.makeTexture(), canvas, key: "" };
      this.textCache.set(clip.id, entry);
    }
    if (entry.key !== key) {
      const ctx = entry.canvas.getContext("2d");
      if (!ctx) return null;
      const props = { ...clip.text };
      drawTextLayer(ctx, tw, th, props, local, Math.max(0.01, clip.duration));
      gl.bindTexture(gl.TEXTURE_2D, entry.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, entry.canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      entry.key = key;
    }
    return { tex: entry.tex, aspect };
  }

  private currentLocalTime = 0;

  renderFrame(project: Project, time: number, assets: MediaAsset[], options: RenderOptions = {}): void {
    if (this.disposed) return;
    const gl = this.gl;
    const w = Math.max(2, Math.floor(options.width ?? this.canvas.width));
    const h = Math.max(2, Math.floor(options.height ?? this.canvas.height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ensureSize(w, h);
    this.assets = new Map(assets.map((a) => [a.id, a]));
    const background = options.background ?? [0, 0, 0];

    // The VAO must be bound before any draw call, including the base composition.
    gl.bindVertexArray(this.vao);

    // Render the base composition.
    const base = this.renderComposition(project, time, w, h);

    // Find an active outgoing transition on any visible track.
    let transition: { type: number; progress: number; nextTime: number } | null = null;
    const orderedTracks = [...project.tracks].sort((a, b) => (a.kind === "text" ? 1 : 0) - (b.kind === "text" ? 1 : 0));
    for (const track of orderedTracks) {
      if (track.hidden || track.kind === "audio") continue;
      const clips = project.clips.filter((c) => c.trackId === track.id).sort((a, b) => a.start - b.start);
      for (let i = 0; i < clips.length - 1; i++) {
        const clip = clips[i];
        const next = clips[i + 1];
        const tr = clip.transitionOut;
        if (!tr) continue;
        const dur = Math.min(tr.duration, clip.duration * 0.9, next.duration * 0.9);
        const trStart = clip.start + clip.duration - dur;
        const adjacent = next.start <= clip.start + clip.duration + 0.25;
        if (!adjacent || time < trStart - 1e-5 || time > clip.start + clip.duration + 1e-5) continue;
        const progress = Math.min(1, Math.max(0, (time - trStart) / Math.max(0.01, dur)));
        const nextTime = Math.min(next.start + next.duration - 1e-4, next.start + (time - trStart));
        if (progress > 0.0001 && progress < 0.9999) {
          transition = { type: TRANSITION_INDEX[tr.kind] ?? 0, progress, nextTime };
          break;
        }
      }
      if (transition) break;
    }

    if (transition) {
      const nextFbo = this.renderComposition(project, transition.nextTime, w, h, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.BLEND);
      const info = this.programs.transition;
      gl.useProgram(info.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, base.tex);
      gl.uniform1i(this.u(info, "uA"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, nextFbo.tex);
      gl.uniform1i(this.u(info, "uB"), 1);
      gl.uniform1i(this.u(info, "uType"), transition.type);
      gl.uniform1f(this.u(info, "uProgress"), transition.progress);
      gl.uniform1f(this.u(info, "uAspect"), w / h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      this.present(base, background);
    }
    gl.bindVertexArray(null);
  }

  private present(fbo: Fbo, background: [number, number, number]): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const info = this.programs.present;
    gl.useProgram(info.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fbo.tex);
    gl.uniform1i(this.u(info, "uTex"), 0);
    gl.uniform2f(this.u(info, "uScale"), 1, 1);
    gl.uniform3f(this.u(info, "uBackground"), background[0], background[1], background[2]);
    gl.uniform1f(this.u(info, "uChecker"), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private renderComposition(project: Project, time: number, w: number, h: number, useTransBuffers = false): Fbo {
    const gl = this.gl;
    let cur = useTransBuffers ? (this.transA as Fbo) : (this.stageA as Fbo);
    let next = useTransBuffers ? (this.transB as Fbo) : (this.stageB as Fbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cur.fb);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Bottom-most track first (tracks are displayed top-most first in the UI).
    const bottomUp = [...project.tracks].reverse();
    for (const track of bottomUp) {
      if (track.hidden || track.kind === "audio") continue;
      const activeClips = project.clips
        .filter((c) => c.trackId === track.id && c.kind !== "audio" && time >= c.start - 1e-6 && time < c.start + c.duration)
        .sort((a, b) => a.start - b.start);
      for (const clip of activeClips) {
        const local = Math.max(0, Math.min(clip.duration, time - clip.start));
        this.currentLocalTime = local;
        if (!this.renderLayer(clip, local, w, h, project)) continue;
        // cur + layer -> next
        gl.bindFramebuffer(gl.FRAMEBUFFER, next.fb);
        gl.viewport(0, 0, w, h);
        gl.disable(gl.BLEND);
        const info = this.programs.composite;
        gl.useProgram(info.program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, cur.tex);
        gl.uniform1i(this.u(info, "uBg"), 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, (this.layerFbo as Fbo).tex);
        gl.uniform1i(this.u(info, "uLayer"), 1);
        gl.uniform1i(this.u(info, "uMode"), MODE_INDEX[clip.blendMode] ?? 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const tmp = cur;
        cur = next;
        next = tmp;
      }
    }
    return cur;
  }

  private renderLayer(clip: Clip, local: number, w: number, h: number, project: Project): boolean {
    const gl = this.gl;
    const asset = clip.assetId ? this.assets.get(clip.assetId) : undefined;
    let sourceTex: WebGLTexture | null = null;
    let srcAspect = 16 / 9;
    if (clip.kind === "text") {
      const textTex = this.getTextTexture(clip);
      if (!textTex) return false;
      sourceTex = textTex.tex;
      srcAspect = textTex.aspect;
    } else {
      if (!asset || (asset.kind !== "video" && asset.kind !== "image")) return false;
      sourceTex = this.getAssetTexture(asset, clip.id);
      if (!sourceTex) return false;
      let sw = asset.width;
      let sh = asset.height;
      if (asset.kind === "video") {
        const video = this.videos.get(clip.id);
        if (video && video.videoWidth) {
          sw = video.videoWidth;
          sh = video.videoHeight;
        }
      }
      srcAspect = sw / Math.max(1, sh);
    }

    const layerFbo = this.layerFbo as Fbo;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layerFbo.fb);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const info = this.programs.layer;
    gl.useProgram(info.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTex);
    gl.uniform1i(this.u(info, "uTex"), 0);
    gl.uniform2f(this.u(info, "uRes"), w, h);

    // Transforms are authored in project/stage pixels (e.g. 1920x1080), so normalize by the
    // project size — not the render target — or positions drift when previewing at a smaller resolution.
    const tf = keyframedTransform(clip, local);
    const stageW = Math.max(1, project.width);
    const stageH = Math.max(1, project.height);
    gl.uniform2f(this.u(info, "uPos"), tf.x / (stageW / 2), tf.y / (stageH / 2));
    gl.uniform1f(this.u(info, "uAngle"), (tf.rotation * Math.PI) / 180);
    gl.uniform1f(this.u(info, "uScale"), Math.max(0.01, tf.scale / 100));
    gl.uniform2f(this.u(info, "uAnchor"), tf.anchorX / 100, tf.anchorY / 100);
    gl.uniform2f(this.u(info, "uFlip"), tf.flipH ? -1 : 1, tf.flipV ? -1 : 1);

    const stageAspect = w / h;
    let baseX = 1;
    let baseY = 1;
    if (clip.kind !== "text") {
      if (srcAspect > stageAspect) baseX = stageAspect / srcAspect;
      else baseY = srcAspect / stageAspect;
    }
    gl.uniform2f(this.u(info, "uBase"), baseX, baseY);
    gl.uniform4f(
      this.u(info, "uCrop"),
      Math.min(0.95, Math.max(0, clip.crop.left / 100)),
      Math.min(0.95, Math.max(0, clip.crop.right / 100)),
      Math.min(0.95, Math.max(0, clip.crop.top / 100)),
      Math.min(0.95, Math.max(0, clip.crop.bottom / 100)),
    );
    gl.uniform1f(this.u(info, "uOpacity"), Math.max(0, Math.min(1, keyframedOpacity(clip, local) / 100)));
    gl.uniform1f(this.u(info, "uIsText"), clip.kind === "text" ? 1 : 0);

    const key = parseHex(clip.chroma.color);
    gl.uniform3f(this.u(info, "uKey"), key[0], key[1], key[2]);
    gl.uniform1f(this.u(info, "uTolerance"), clip.chroma.enabled ? Math.max(0.01, clip.chroma.tolerance) : 0);
    gl.uniform1f(this.u(info, "uSpill"), clip.chroma.enabled ? clip.chroma.spill : 0);

    const g = keyframedGrade(clip, local);
    const grade = [
      g.exposure / 100, g.contrast / 100, g.saturation / 100, g.temperature / 100, g.tint / 100,
      g.highlights / 100, g.shadows / 100, g.vignette / 100, g.blur / 100,
    ];
    gl.uniform1fv(this.u(info, "uGrade"), new Float32Array(grade));

    const ids = new Int32Array(4);
    const amts = new Float32Array(4);
    clip.effects.slice(0, 4).forEach((fx, i) => {
      ids[i] = EFFECT_SHADER_INDEX[fx.shader] ?? 0;
      amts[i] = Math.max(0, Math.min(1, fx.amount / 100));
    });
    gl.uniform1iv(this.u(info, "uEffects"), ids);
    gl.uniform1fv(this.u(info, "uEffectAmt"), amts);

    gl.uniform1f(this.u(info, "uTime"), (performance.now() - this.startTime) / 1000);
    const flash = parseHex(clip.flashColor ?? "#ffffff");
    gl.uniform3f(this.u(info, "uFlash"), flash[0], flash[1], flash[2]);
    gl.uniform1f(this.u(info, "uFlashAmt"), clip.kind === "text" ? 0 : flashAt(clip, local));

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  getDiagnostics(): string {
    const gl = this.gl;
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    return dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "WebGL2";
  }

  dispose(): void {
    this.disposed = true;
    const gl = this.gl;
    for (const fbo of [this.layerFbo, this.stageA, this.stageB, this.transA, this.transB]) this.destroyFbo(fbo);
    for (const tex of this.assetTextures.values()) gl.deleteTexture(tex);
    for (const entry of this.textCache.values()) gl.deleteTexture(entry.tex);
    this.assetTextures.clear();
    this.textCache.clear();
    this.imageEls.clear();
  }
}

export function findClipAt(project: Project, clipId: string): Clip | undefined {
  return project.clips.find((c) => c.id === clipId);
}

/** Source time for a clip at a given timeline time (re-exported for the preview sync loop). */
export function clipSourceTime(clip: Clip, timelineTime: number, assetDuration: number): number {
  return sourceTimeAt(clip, timelineTime - clip.start, assetDuration);
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAudioEngine, PEAKS_PER_SECOND } from "@/lib/audio";
import { sourceTimeAt } from "@/lib/keyframes";
import { clamp, uid, type Clip, type Marker, type MediaAsset, type Project, type StudioSettings, type Track } from "@/lib/types";
import { fmtShort, fmtTime, snapTime } from "@/lib/utils";
import { useEditor, usePlayback } from "./EditorContext";
import { MIN_CLIP, assetDurationMap, splitProjectAt, timelineLength } from "./ops";

const RULER_H = 30;
const MARKER_COLORS = ["#f59e0b", "#0ea5e9", "#8b5cf6", "#ec4899", "#10b981", "#ef4444"];

interface Row {
  track: Track;
  y: number;
  h: number;
}

interface DragState {
  kind: "clip" | "marquee";
  mode?: "move" | "trim-left" | "trim-right";
  clipId?: string;
  moving: { id: string; start: number; trackId: string }[];
  origClips: Record<string, Clip>;
  startX: number;
  startY: number;
  started: boolean;
  additive: boolean;
  baseSelection: string[];
  marquee?: { x0: number; y0: number; x1: number; y1: number };
  snapLine?: number | null;
}

const imgCache = new Map<string, HTMLImageElement>();

function trackRows(project: Project, trackHeight: number): Row[] {
  const scale = clamp(trackHeight / 64, 0.7, 1.6);
  const rows: Row[] = [];
  let y = 0;
  for (const track of project.tracks) {
    const h = Math.round(track.height * scale);
    rows.push({ track, y, h });
    y += h;
  }
  return rows;
}

function acceptsKind(track: Track, kind: Clip["kind"]): boolean {
  if (track.locked) return false;
  if (track.kind === "audio") return kind === "audio";
  if (track.kind === "text") return kind === "text";
  return kind === "video" || kind === "image" || kind === "text";
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + "…").width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + "…";
}

function pickRulerStep(zoom: number): number {
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  for (const s of steps) if (s * zoom >= 58) return s;
  return 600;
}

function formatTick(t: number, step: number, fps: number): string {
  if (step >= 1) return fmtShort(t);
  return `${t < 10 ? t.toFixed(1) : Math.round(t)}s`;
  void fps;
}

interface DrawArgs {
  project: Project;
  assets: MediaAsset[];
  filmstrips: Record<string, string[]>;
  peaks: Record<string, Float32Array>;
  settings: StudioSettings;
  zoom: number;
  selection: Set<string>;
  time: number;
  contentWidth: number;
  rows: Row[];
  drag: DragState | null;
  accent: string;
  dark: boolean;
  onImageLoad: () => void;
}

function drawRuler(canvas: HTMLCanvasElement, args: DrawArgs, dpr: number): void {
  const { project, zoom, contentWidth, time, accent, dark, rows } = args;
  const w = Math.max(2, Math.round(contentWidth * dpr));
  const h = Math.round(RULER_H * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, contentWidth, RULER_H);
  ctx.fillStyle = dark ? "#14131d" : "#f4f2fb";
  ctx.fillRect(0, 0, contentWidth, RULER_H);
  ctx.strokeStyle = dark ? "rgba(255,255,255,0.09)" : "rgba(20,14,50,0.1)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, RULER_H - 0.5);
  ctx.lineTo(contentWidth, RULER_H - 0.5);
  ctx.stroke();

  const step = pickRulerStep(zoom);
  const total = timelineLength(project);
  const end = Math.ceil(total / step) * step;
  ctx.font = "500 10px 'Avenir Next', 'Segoe UI', system-ui, sans-serif";
  ctx.textBaseline = "middle";
  for (let t = 0; t <= end + 1e-6; t += step) {
    const x = Math.round(t * zoom) + 0.5;
    if (x > contentWidth) break;
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.18)" : "rgba(20,14,50,0.18)";
    ctx.beginPath();
    ctx.moveTo(x, RULER_H - 11);
    ctx.lineTo(x, RULER_H);
    ctx.stroke();
    ctx.fillStyle = dark ? "rgba(230,226,250,0.6)" : "rgba(40,32,80,0.62)";
    ctx.fillText(formatTick(t, step, project.fps), x + 4, RULER_H / 2 - 4);
    for (let k = 1; k < 5; k++) {
      const mx = Math.round((t + (step * k) / 5) * zoom) + 0.5;
      if (mx > contentWidth) break;
      ctx.strokeStyle = dark ? "rgba(255,255,255,0.09)" : "rgba(20,14,50,0.09)";
      ctx.beginPath();
      ctx.moveTo(mx, RULER_H - 5);
      ctx.lineTo(mx, RULER_H);
      ctx.stroke();
    }
  }

  // Markers as small flags.
  ctx.font = "600 10px 'Avenir Next', 'Segoe UI', system-ui, sans-serif";
  for (const m of project.markers) {
    const x = Math.round(m.time * zoom) + 0.5;
    if (x > contentWidth + 20) continue;
    ctx.fillStyle = m.color || "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(x, 1);
    ctx.lineTo(x + 9, 5);
    ctx.lineTo(x, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - 0.5, 0, 1.5, RULER_H - 4);
    const label = truncate(ctx, m.label, 90);
    const tw = ctx.measureText(label).width;
    if (x + tw + 16 < contentWidth) {
      ctx.fillStyle = dark ? "rgba(255,255,255,0.65)" : "rgba(30,22,70,0.68)";
      ctx.fillText(label, x + 5, 15);
    }
  }

  // Playhead head.
  const px = Math.round(time * zoom) + 0.5;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(px - 6, RULER_H - 12);
  ctx.lineTo(px, RULER_H);
  ctx.lineTo(px + 6, RULER_H - 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(px - 1, RULER_H - 12, 2, 12);
  void rows;
}

function drawLanes(canvas: HTMLCanvasElement, args: DrawArgs, dpr: number, lanesHeight: number): void {
  const { project, assets, filmstrips, peaks, settings, zoom, selection, time, contentWidth, rows, drag, accent, dark, onImageLoad } = args;
  const w = Math.max(2, Math.round(contentWidth * dpr));
  const h = Math.max(2, Math.round(lanesHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, contentWidth, lanesHeight);
  ctx.fillStyle = dark ? "#0f0e17" : "#fbfaff";
  ctx.fillRect(0, 0, contentWidth, lanesHeight);

  // Track lane backgrounds.
  for (const row of rows) {
    ctx.fillStyle = row.track.kind === "audio"
      ? dark ? "rgba(139,92,246,0.055)" : "rgba(124,58,237,0.04)"
      : row.track.kind === "text"
        ? dark ? "rgba(236,72,153,0.05)" : "rgba(219,39,119,0.035)"
        : dark ? "rgba(255,255,255,0.025)" : "rgba(20,14,50,0.02)";
    ctx.fillRect(0, row.y, contentWidth, row.h);
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.07)" : "rgba(20,14,50,0.08)";
    ctx.beginPath();
    ctx.moveTo(0, row.y + row.h - 0.5);
    ctx.lineTo(contentWidth, row.y + row.h - 0.5);
    ctx.stroke();
    if (row.track.hidden || row.track.locked) {
      ctx.fillStyle = dark ? "rgba(0,0,0,0.3)" : "rgba(255,255,255,0.45)";
      ctx.fillRect(0, row.y, contentWidth, row.h);
    }
  }

  // Subtle shade after the content end so the editable region is clear.
  const contentEnd = project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
  if (contentEnd > 0) {
    const ex = contentEnd * zoom;
    if (ex < contentWidth) {
      ctx.fillStyle = dark ? "rgba(0,0,0,0.22)" : "rgba(20,14,50,0.035)";
      ctx.fillRect(ex, 0, contentWidth - ex, lanesHeight);
    }
  }

  // Minor grid lines aligned with the ruler step.
  const step = pickRulerStep(zoom);
  ctx.strokeStyle = dark ? "rgba(255,255,255,0.035)" : "rgba(20,14,50,0.035)";
  for (let t = 0; t * zoom <= contentWidth; t += step) {
    const x = Math.round(t * zoom) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, lanesHeight);
    ctx.stroke();
  }

  const assetMap = new Map(assets.map((a) => [a.id, a]));

  for (const row of rows) {
    const clips = project.clips.filter((c) => c.trackId === row.track.id).sort((a, b) => a.start - b.start);
    for (const clip of clips) {
      const x = clip.start * zoom;
      const cw = Math.max(4, clip.duration * zoom);
      const y = row.y + 4;
      const ch = Math.max(12, row.h - 8);
      if (x > contentWidth + 40 || x + cw < -40) continue;
      const selected = selection.has(clip.id);
      const dim = row.track.hidden;
      ctx.save();
      roundRectPath(ctx, x, y, cw, ch, 7);
      ctx.clip();
      ctx.globalAlpha = dim ? 0.4 : 1;

      // Base color gradient.
      const grad = ctx.createLinearGradient(x, y, x, y + ch);
      grad.addColorStop(0, clip.color);
      grad.addColorStop(1, shade(clip.color, -26));
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cw, ch);

      // Filmstrip / thumbnail preview.
      if (clip.kind === "video" || clip.kind === "image") {
        const strip = clip.assetId ? filmstrips[clip.assetId] : undefined;
        if (strip && strip.length > 0) {
          const tileW = Math.max(48, Math.round((ch * 16) / 9));
          const count = Math.max(1, Math.ceil(cw / tileW));
          for (let i = 0; i < count; i++) {
            const url = strip[Math.min(strip.length - 1, Math.floor(((i + 0.5) / count) * strip.length))];
            let img = imgCache.get(url);
            if (!img) {
              img = new Image();
              img.onload = onImageLoad;
              img.src = url;
              imgCache.set(url, img);
            }
            if (img.complete && img.naturalWidth > 0) {
              const ar = img.naturalWidth / Math.max(1, img.naturalHeight);
              const dh = ch;
              const dw = dh * ar;
              const dx = x + i * tileW;
              try {
                ctx.drawImage(img, dx, y, tileW, dh);
              } catch {
                // ignore a frame that is still decoding
              }
              void dw;
            }
          }
          ctx.fillStyle = dark ? "rgba(8,6,16,0.42)" : "rgba(10,8,24,0.38)";
          ctx.fillRect(x, y, cw, Math.min(ch, 20));
        }
      }

      // Waveform for audio-bearing clips.
      const env = clip.assetId ? peaks[clip.assetId] : undefined;
      if (clip.kind === "audio" || (clip.kind === "video" && env)) {
        if (clip.kind === "video") {
          ctx.fillStyle = dark ? "rgba(8,6,16,0.55)" : "rgba(10,8,24,0.5)";
          ctx.fillRect(x, y + ch - Math.min(ch * 0.34, 22), cw, Math.min(ch * 0.34, 22));
        }
        if (env && env.length > 0) {
          const waveTop = clip.kind === "audio" ? y : y + ch - Math.min(ch * 0.34, 22);
          const waveH = clip.kind === "audio" ? ch : Math.min(ch * 0.34, 22);
          const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
          const assetDur = asset?.duration ?? clip.inPoint + clip.duration * clip.speed;
          const mid = waveTop + waveH / 2;
          const maxBar = waveH * 0.42;
          const style = settings.waveformStyle;
          ctx.fillStyle = clip.kind === "audio" ? "rgba(255,255,255,0.68)" : "rgba(255,255,255,0.5)";
          const barStep = style === "bars" ? 3 : 2;
          for (let px = 0; px < cw; px += barStep) {
            const local = (px / zoom);
            const src = sourceTimeAt(clip, local, assetDur);
            const b = Math.max(0, Math.min(env.length - 1, Math.floor(src * PEAKS_PER_SECOND)));
            let peak = env[b] ?? 0;
            // Take the max over nearby buckets so zoomed-out clips stay legible.
            const span = Math.max(1, Math.floor((1 / zoom) * PEAKS_PER_SECOND));
            for (let k = 1; k <= 2; k++) peak = Math.max(peak, env[Math.min(env.length - 1, b + k * span)] ?? 0);
            const amp = Math.pow(clamp(peak, 0, 1), 0.72) * maxBar;
            if (amp < 0.4) continue;
            if (style === "mirrored") ctx.fillRect(x + px, mid - amp, barStep - 0.6, amp * 2);
            else if (style === "bottom") ctx.fillRect(x + px, waveTop + waveH - 2 - amp * 2, barStep - 0.6, amp * 2);
            else ctx.fillRect(x + px, mid - amp, barStep - 1, amp * 2);
          }
        }
      }

      // Label strip.
      ctx.font = "600 11px 'Avenir Next', 'Segoe UI', system-ui, sans-serif";
      ctx.textBaseline = "middle";
      const icon = clip.kind === "audio" ? "♪" : clip.kind === "text" ? "Aa" : clip.kind === "image" ? "▣" : "▶";
      const badges: string[] = [];
      if (Math.abs(clip.speed - 1) > 0.01) badges.push(`${Number(clip.speed.toFixed(2))}×`);
      if (clip.freezeAt != null) badges.push("❄");
      if (clip.reverse) badges.push("⇆");
      if (clip.effects.length > 0) badges.push(`fx ${clip.effects.length}`);
      if (clip.keyframes.length > 0) badges.push("◆");
      const label = `${icon} ${clip.name}${badges.length ? " · " + badges.join(" ") : ""}`;
      const shadow = ctx.createLinearGradient(x, y, x, y + Math.min(ch, 26));
      shadow.addColorStop(0, "rgba(8,6,18,0.62)");
      shadow.addColorStop(1, "rgba(8,6,18,0)");
      if (clip.kind === "audio" || clip.kind === "text") {
        ctx.fillStyle = shadow;
        ctx.fillRect(x, y, cw, Math.min(ch, 26));
      }
      if (cw > 34) {
        const text = truncate(ctx, label, Math.max(10, cw - 16));
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillText(text, x + 8, y + 12);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, x + 7, y + 11);
      }

      // Outgoing transition marker on the clip's trailing edge.
      if (clip.transitionOut) {
        const trw = Math.min(cw * 0.9, clip.transitionOut.duration * zoom);
        ctx.fillStyle = "rgba(255,255,255,0.15)";
        ctx.fillRect(x + cw - trw, y, trw, ch);
        ctx.strokeStyle = "rgba(255,255,255,0.8)";
        ctx.lineWidth = 1;
        for (let k = -ch; k < trw; k += 7) {
          ctx.beginPath();
          ctx.moveTo(x + cw - trw + k, y + ch);
          ctx.lineTo(x + cw - trw + k + ch, y);
          ctx.stroke();
        }
        if (trw > 26) {
          ctx.fillStyle = "rgba(8,6,18,0.7)";
          const pillW = 24;
          roundRectPath(ctx, x + cw - trw / 2 - pillW / 2, y + ch / 2 - 9, pillW, 18, 9);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = "600 11px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("⇄", x + cw - trw / 2, y + ch / 2 + 0.5);
          ctx.textAlign = "left";
        }
      }
      if (clip.transitionIn) {
        ctx.fillStyle = "rgba(255,255,255,0.1)";
        ctx.fillRect(x, y, Math.min(4, cw), ch);
        ctx.fillStyle = accent;
        ctx.fillRect(x, y, 3, ch);
      }

      // Keyframe diamonds along the bottom edge.
      if (clip.keyframes.length > 0) {
        const times = Array.from(new Set(clip.keyframes.map((k) => Math.round(k.time * 100) / 100))).sort((a, b) => a - b);
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.lineWidth = 1;
        for (const kt of times) {
          const kx = Math.min(x + cw - 5, Math.max(x + 5, x + kt * zoom));
          const ky = y + ch - 7;
          ctx.beginPath();
          ctx.moveTo(kx, ky - 3.5);
          ctx.lineTo(kx + 3.5, ky);
          ctx.lineTo(kx, ky + 3.5);
          ctx.lineTo(kx - 3.5, ky);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Selected outline + trim handles.
      if (selected) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        roundRectPath(ctx, x + 1, y + 1, cw - 2, ch - 2, 6);
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        roundRectPath(ctx, x + 2.5, y + 2.5, cw - 5, ch - 5, 5);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        roundRectPath(ctx, x + 3, y + ch / 2 - 12, 5, 24, 2.5);
        ctx.fill();
        roundRectPath(ctx, x + cw - 8, y + ch / 2 - 12, 5, 24, 2.5);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Empty-state hint.
  if (project.clips.length === 0) {
    ctx.fillStyle = dark ? "rgba(255,255,255,0.4)" : "rgba(30,22,70,0.45)";
    ctx.font = "600 13px 'Avenir Next', 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Add media or text from the left library, or press Ctrl/⌘ K and load the demo project.", Math.max(240, contentWidth / 2), lanesHeight / 2);
    ctx.textAlign = "left";
  }

  // Marquee rectangle.
  if (drag?.kind === "marquee" && drag.marquee) {
    const { x0, y0, x1, y1 } = drag.marquee;
    const rx = Math.min(x0, x1);
    const ry = Math.min(y0, y1);
    const rw = Math.abs(x1 - x0);
    const rh = Math.abs(y1 - y0);
    ctx.fillStyle = "rgba(124,58,237,0.16)";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw, rh);
  }

  // Snap guide line.
  if (drag?.snapLine != null) {
    const sx = Math.round(drag.snapLine * zoom) + 0.5;
    ctx.strokeStyle = "#facc15";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, lanesHeight);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Playhead line.
  const px = Math.round(time * zoom) + 0.5;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px, 0);
  ctx.lineTo(px, lanesHeight);
  ctx.stroke();
}

function shade(hex: string, percent: number): string {
  const h = hex.replace("#", "");
  if (h.length !== 6) return hex;
  const num = parseInt(h, 16);
  const amt = Math.round(2.55 * percent);
  const r = clamp((num >> 16) + amt, 0, 255);
  const g = clamp(((num >> 8) & 255) + amt, 0, 255);
  const b = clamp((num & 255) + amt, 0, 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function snapCandidates(project: Project, excludeIds: Set<string>, playhead: number): number[] {
  const out: number[] = [0, playhead];
  for (const c of project.clips) {
    if (excludeIds.has(c.id)) continue;
    out.push(c.start, c.start + c.duration);
  }
  for (const m of project.markers) out.push(m.time);
  return out;
}

function Meter({ accent }: { accent: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = ref.current;
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = 170;
      const chh = 22;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(chh * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(chh * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, chh);
      const [l, r] = getAudioEngine().getMeters();
      const levels = [l, r];
      for (let i = 0; i < 2; i++) {
        const y = i * 11 + 2;
        ctx.fillStyle = "rgba(255,255,255,0.09)";
        roundRectPath(ctx, 18, y, cw - 18, 7, 3.5);
        ctx.fill();
        const norm = clamp((levels[i] + 60) / 60, 0, 1);
        const w = (cw - 18) * norm;
        if (w > 1) {
          const grad = ctx.createLinearGradient(18, 0, cw, 0);
          grad.addColorStop(0, accent);
          grad.addColorStop(0.75, "#facc15");
          grad.addColorStop(1, "#ef4444");
          ctx.fillStyle = grad;
          roundRectPath(ctx, 18, y, Math.max(3.5, w), 7, 3.5);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.font = "700 8px 'Avenir Next', 'Segoe UI', sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillText(i === 0 ? "L" : "R", 4, y + 4);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [accent]);
  return <canvas ref={ref} className="tl-meter" title="Master output meter (L / R)" aria-label="Master output meter" />;
}

export function Timeline() {
  const ed = useEditor();
  const { time } = usePlayback();
  const scrollRef = useRef<HTMLDivElement>(null);
  const headsRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLCanvasElement>(null);
  const lanesRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const scrubRef = useRef(false);
  const autoFitRef = useRef(true);
  const [viewportW, setViewportW] = useState(900);
  const [imgTick, setImgTick] = useState(0);
  const [marqueeTick, setMarqueeTick] = useState(0);

  const edRef = useRef(ed);
  edRef.current = ed;
  const timeRef = useRef(time);
  timeRef.current = time;

  const zoom = ed.zoom;
  const rows = useMemo(() => trackRows(ed.project, ed.settings.trackHeight), [ed.project, ed.settings.trackHeight]);
  const lanesHeight = useMemo(() => rows.reduce((s, r) => s + r.h, 0), [rows]);
  const len = timelineLength(ed.project);
  const contentWidth = Math.max(viewportW, Math.ceil(len * zoom + 80));

  const fitForWidth = useCallback((vw: number, el?: HTMLElement | null) => {
    if (vw < 80) return;
    const p = edRef.current.project;
    const clipEnd = p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
    const content = clipEnd > 0.05 ? clipEnd : Math.min(Math.max(1, p.duration), 60);
    const next = clamp((vw - 44) / (content + 0.5), 8, 400);
    edRef.current.setZoom(Math.round(next * 10) / 10);
    if (el) el.scrollLeft = 0;
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.max(200, el.clientWidth);
      setViewportW(w);
      // Until the user zooms by hand, keep the timeline fitted while panels settle or resize.
      if (autoFitRef.current) fitForWidth(w, el);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitForWidth]);

  const fit = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    autoFitRef.current = true;
    fitForWidth(el.clientWidth || 900, el);
  }, [fitForWidth]);

  useEffect(() => {
    if (ed.fitSignal > 0) fit();
  }, [ed.fitSignal, fit]);

  // While the user has not zoomed by hand, refit when clips extend the timeline (e.g. demo load).
  useEffect(() => {
    if (!autoFitRef.current) return;
    const el = scrollRef.current;
    if (el) fitForWidth(Math.max(200, el.clientWidth), el);
  }, [len, fitForWidth]);

  const manualZoom = useCallback((next: number) => {
    autoFitRef.current = false;
    edRef.current.setZoom(next);
  }, []);

  // Keep the track headers vertically aligned with the lane scroll.
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    const heads = headsRef.current;
    if (!el || !heads) return;
    heads.style.transform = `translateY(${-el.scrollTop}px)`;
  }, []);

  // Ctrl / Cmd + wheel zooms around the pointer.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left + el.scrollLeft;
      const t = cursorX / edRef.current.zoom;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = clamp(edRef.current.zoom * factor, 8, 400);
      autoFitRef.current = false;
      edRef.current.setZoom(Math.round(nextZoom * 10) / 10);
      window.requestAnimationFrame(() => {
        el.scrollLeft = Math.max(0, t * nextZoom - (e.clientX - rect.left));
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Draw both canvases whenever anything visible changes.
  useEffect(() => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const args: DrawArgs = {
      project: ed.project,
      assets: ed.assets,
      filmstrips: ed.filmstrips,
      peaks: ed.peaks,
      settings: ed.settings,
      zoom,
      selection: new Set(ed.selection),
      time,
      contentWidth,
      rows,
      drag: dragRef.current,
      accent: ed.settings.accent,
      dark: ed.settings.theme === "dark",
      onImageLoad: () => setImgTick((n) => n + 1),
    };
    if (rulerRef.current) drawRuler(rulerRef.current, args, dpr);
    if (lanesRef.current) drawLanes(lanesRef.current, args, dpr, Math.max(rows.length > 0 ? lanesHeight : 120, lanesHeight));
  }, [ed.project, ed.assets, ed.filmstrips, ed.peaks, ed.settings, ed.selection, zoom, time, contentWidth, rows, lanesHeight, imgTick, marqueeTick]);

  const seekFromEvent = useCallback((clientX: number) => {
    const canvas = rulerRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const t = clamp(x / edRef.current.zoom, 0, timelineLength(edRef.current.project));
    // Snap scrubbing to frames.
    const fps = edRef.current.project.fps || 30;
    edRef.current.seek(Math.round(t * fps) / fps);
  }, []);

  const onRulerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      // Clicking a marker flag jumps to it.
      if (y < 12) {
        for (const m of edRef.current.project.markers) {
          const mx = m.time * edRef.current.zoom;
          if (x >= mx - 2 && x <= mx + 12) {
            edRef.current.seek(m.time);
            e.preventDefault();
            return;
          }
        }
      }
      scrubRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or already released pointers need no capture.
      }
      seekFromEvent(e.clientX);
      e.preventDefault();
    },
    [seekFromEvent],
  );

  const onRulerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!scrubRef.current) return;
      seekFromEvent(e.clientX);
    },
    [seekFromEvent],
  );

  const onRulerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    scrubRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  const onLanesDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const edNow = edRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const z = edNow.zoom;
    const t = px / z;
    const proj = edNow.project;
    const layout = trackRows(proj, edNow.settings.trackHeight);
    const row = layout.find((r) => py >= r.y && py < r.y + r.h);
    if (row) edNow.setActiveTrackId(row.track.id);

    if (edNow.tool === "razor") {
      if (!row) return;
      const clip = proj.clips.find(
        (c) => c.trackId === row.track.id && t > c.start + MIN_CLIP && t < c.start + c.duration - MIN_CLIP,
      );
      if (clip) {
        const durations = assetDurationMap(edNow.assets);
        const before = proj.clips.length;
        edNow.apply((p) => splitProjectAt(p, t, [clip.id], durations));
        if (edNow.project.clips.length >= before) edNow.notify(`Split ${clip.name} at ${fmtTime(t, proj.fps)}.`, "ok");
      }
      return;
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or already released pointers need no capture.
    }
    const hitClip = row
      ? proj.clips
          .filter((c) => c.trackId === row.track.id)
          .sort((a, b) => b.start - a.start)
          .find((c) => t >= c.start && t <= c.start + c.duration)
      : undefined;

    if (hitClip) {
      const alreadySelected = edNow.selection.includes(hitClip.id);
      let movingIds: string[];
      if (e.shiftKey) {
        movingIds = Array.from(new Set([...edNow.selection, hitClip.id]));
        if (alreadySelected) movingIds = movingIds.filter((id) => id !== hitClip.id);
        edNow.select([hitClip.id], true);
      } else if (alreadySelected) {
        movingIds = [...edNow.selection];
      } else {
        movingIds = [hitClip.id];
        edNow.select([hitClip.id]);
      }
      const movingClips = proj.clips.filter((c) => movingIds.includes(c.id));
      const origClips: Record<string, Clip> = {};
      for (const c of movingClips) origClips[c.id] = JSON.parse(JSON.stringify(c)) as Clip;
      const left = hitClip.start * z;
      const right = (hitClip.start + hitClip.duration) * z;
      let mode: DragState["mode"] = "move";
      if (alreadySelected && px - left <= 7 && edNow.selection.length === 1) mode = "trim-left";
      else if (alreadySelected && right - px <= 7 && edNow.selection.length === 1) mode = "trim-right";
      dragRef.current = {
        kind: "clip",
        mode,
        clipId: hitClip.id,
        moving: movingClips.map((c) => ({ id: c.id, start: c.start, trackId: c.trackId })),
        origClips,
        startX: px,
        startY: py,
        started: false,
        additive: false,
        baseSelection: [...edNow.selection],
        snapLine: null,
      };
    } else {
      if (!e.shiftKey) edNow.select([]);
      dragRef.current = {
        kind: "marquee",
        moving: [],
        origClips: {},
        startX: px,
        startY: py,
        started: false,
        additive: e.shiftKey,
        baseSelection: [...edNow.selection],
        marquee: { x0: px, y0: py, x1: px, y1: py },
        snapLine: null,
      };
    }
    e.preventDefault();
  }, []);

  const onLanesMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const edNow = edRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const dx = px - drag.startX;
    const dy = py - drag.startY;
    const z = edNow.zoom;
    const proj = edNow.project;

    if (drag.kind === "marquee") {
      drag.marquee = { x0: drag.startX, y0: drag.startY, x1: px, y1: py };
      drag.started = true;
      setMarqueeTick((n) => n + 1);
      void dy;
      return;
    }

    if (!drag.started) {
      if (Math.hypot(dx, dy) < 3) return;
      edNow.beginGesture();
      drag.started = true;
    }

    const movingIds = new Set(drag.moving.map((m) => m.id));
    const candidates = edNow.snap ? snapCandidates(proj, movingIds, timeRef.current) : [];
    const threshold = 8 / z;
    const layout = trackRows(proj, edNow.settings.trackHeight);

    if (drag.mode === "move") {
      const primary = drag.moving[0];
      if (!primary) return;
      const origPrimary = drag.origClips[primary.id];
      if (!origPrimary) return;
      let desiredStart = primary.start + dx / z;
      let snapLine: number | null = null;
      if (edNow.snap) {
        const snapped = snapTime(desiredStart, candidates, threshold);
        if (snapped !== desiredStart) snapLine = snapped;
        desiredStart = snapped;
      }
      const delta = desiredStart - primary.start;
      // Vertical track change (single clip only, compatible tracks).
      let targetTrackId: string | null = null;
      if (drag.moving.length === 1) {
        const targetRow = layout.find((r) => py >= r.y && py < r.y + r.h);
        if (targetRow && targetRow.track.id !== primary.trackId && acceptsKind(targetRow.track, origPrimary.kind)) {
          targetTrackId = targetRow.track.id;
        }
      }
      drag.snapLine = snapLine;
      edNow.live((p) => ({
        ...p,
        clips: p.clips.map((c) => {
          const orig = drag.origClips[c.id];
          if (!orig) return c;
          return {
            ...c,
            start: Math.max(0, Math.round((orig.start + delta) * 1000) / 1000),
            trackId: targetTrackId ?? orig.trackId,
          };
        }),
      }));
      return;
    }

    // Trim operations act on the primary clip.
    const id = drag.clipId;
    const orig = id ? drag.origClips[id] : undefined;
    if (!id || !orig) return;
    const asset = orig.assetId ? edNow.assets.find((a) => a.id === orig.assetId) : undefined;
    const assetDur = asset?.duration ?? orig.inPoint + orig.duration * orig.speed;
    const speed = Math.max(0.05, orig.speed);
    const isMedia = orig.kind === "video" || orig.kind === "audio" || orig.kind === "image";
    let snapLine: number | null = null;

    if (drag.mode === "trim-left") {
      let desired = orig.start + dx / z;
      if (edNow.snap) {
        const snapped = snapTime(desired, candidates, threshold);
        if (snapped !== desired) snapLine = snapped;
        desired = snapped;
      }
      let newStart = clamp(desired, 0, orig.start + orig.duration - MIN_CLIP);
      let delta = newStart - orig.start;
      let newIn = orig.inPoint;
      if (isMedia && orig.kind !== "image" && orig.freezeAt == null) {
        if (!orig.reverse) {
          const minDelta = -orig.inPoint / speed;
          if (delta < minDelta) {
            delta = minDelta;
            newStart = orig.start + delta;
          }
          newIn = clamp(orig.inPoint + delta * speed, 0, Math.max(0, assetDur - 0.01));
        } else {
          const minDelta = -(assetDur - (orig.inPoint + orig.duration * speed)) / speed;
          if (delta < minDelta) {
            delta = minDelta;
            newStart = orig.start + delta;
          }
        }
      }
      const newDur = orig.start + orig.duration - newStart;
      drag.snapLine = snapLine;
      edNow.live((p) => ({
        ...p,
        clips: p.clips.map((c) => (c.id === id ? { ...c, start: Math.round(newStart * 1000) / 1000, duration: Math.round(newDur * 1000) / 1000, inPoint: newIn } : c)),
      }));
      return;
    }

    // trim-right
    let desiredEnd = orig.start + orig.duration + dx / z;
    if (edNow.snap) {
      const snapped = snapTime(desiredEnd, candidates, threshold);
      if (snapped !== desiredEnd) snapLine = snapped;
      desiredEnd = snapped;
    }
    let newEnd = Math.max(orig.start + MIN_CLIP, desiredEnd);
    if (orig.kind === "image" || orig.kind === "text") {
      newEnd = Math.min(newEnd, orig.start + 600);
    } else if (isMedia && orig.freezeAt == null && !(orig.speedRamp && orig.speedRamp.length >= 2)) {
      const sourceAvail = orig.reverse ? orig.inPoint + orig.duration * speed : Math.max(0, assetDur - orig.inPoint);
      const maxDur = Math.max(MIN_CLIP, sourceAvail / speed);
      newEnd = Math.min(newEnd, orig.start + maxDur);
    }
    const newDur = Math.max(MIN_CLIP, newEnd - orig.start);
    drag.snapLine = snapLine;
    edNow.live((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === id ? { ...c, duration: Math.round(newDur * 1000) / 1000 } : c)),
    }));
  }, []);

  const onLanesUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (!drag) return;
      const edNow = edRef.current;
      if (drag.kind === "marquee" && drag.marquee) {
        const { x0, y0, x1, y1 } = drag.marquee;
        const minX = Math.min(x0, x1) / edNow.zoom;
        const maxX = Math.max(x0, x1) / edNow.zoom;
        const minY = Math.min(y0, y1);
        const maxY = Math.max(y0, y1);
        const layout = trackRows(edNow.project, edNow.settings.trackHeight);
        const hits = edNow.project.clips
          .filter((c) => {
            const row = layout.find((r) => r.track.id === c.trackId);
            if (!row) return false;
            if (row.y + row.h < minY || row.y > maxY) return false;
            return c.start < maxX && c.start + c.duration > minX;
          })
          .map((c) => c.id);
        const ids = drag.additive ? Array.from(new Set([...drag.baseSelection, ...hits])) : hits;
        edNow.select(ids);
      }
      setMarqueeTick((n) => n + 1);
    },
    [],
  );

  const addMarker = useCallback(() => {
    const edNow = edRef.current;
    const t = Math.round(edNow.getTime() * 100) / 100;
    edNow.apply((p) => {
      const marker: Marker = {
        id: uid("mk"),
        time: t,
        label: `Marker ${p.markers.length + 1}`,
        color: MARKER_COLORS[p.markers.length % MARKER_COLORS.length],
      };
      return { ...p, markers: [...p.markers, marker] };
    });
    edNow.notify(`Marker added at ${fmtTime(t, edNow.project.fps)}.`, "info");
  }, []);

  const zoomBy = useCallback((factor: number) => {
    autoFitRef.current = false;
    const edNow = edRef.current;
    edNow.setZoom(Math.round(clamp(edNow.zoom * factor, 8, 400) * 10) / 10);
  }, []);

  return (
    <section className="tl-panel" aria-label="Timeline">
      <div className="tl-toolbar" role="toolbar" aria-label="Timeline tools">
        <div className="tl-tool-group">
          <button className={`tl-tool-btn ${ed.tool === "select" ? "active" : ""}`} title="Select tool" onClick={() => ed.setTool("select")}>
            <span aria-hidden>⬚</span> Select
          </button>
          <button className={`tl-tool-btn ${ed.tool === "razor" ? "active" : ""}`} title="Razor tool — click a clip to cut it" onClick={() => ed.setTool("razor")}>
            <span aria-hidden>✂</span> Razor
          </button>
          <button className="tl-tool-btn" title="Split selected clips at the playhead (B)" onClick={() => ed.splitAtPlayhead()}>
            <span aria-hidden>⫿</span> Split
          </button>
        </div>
        <span className="tl-tool-sep" />
        <div className="tl-tool-group">
          <button className="tl-tool-btn" title="Duplicate selected clips (Ctrl/⌘ D)" onClick={() => ed.duplicateSelected()} disabled={ed.selection.length === 0}>
            Duplicate
          </button>
          <button className="tl-tool-btn danger" title="Delete selected clips (Delete)" onClick={() => ed.deleteSelected(false)} disabled={ed.selection.length === 0}>
            Delete
          </button>
          <button className="tl-tool-btn" title="Ripple delete: close the gap left behind (Shift+Backspace)" onClick={() => ed.deleteSelected(true)} disabled={ed.selection.length === 0}>
            Ripple delete
          </button>
        </div>
        <span className="tl-tool-sep" />
        <div className="tl-tool-group">
          <button className={`tl-tool-btn ${ed.snap ? "active" : ""}`} title="Toggle snapping (N)" onClick={() => ed.setSnap(!ed.snap)}>
            <span aria-hidden>🧲</span> Snap {ed.snap ? "on" : "off"}
          </button>
          <button className="tl-tool-btn" title="Link selected clips so they move and select together (Ctrl/⌘ L)" onClick={() => ed.toggleLink()}>
            Link
          </button>
          <button className="tl-tool-btn" title="Add a marker at the playhead (M)" onClick={addMarker}>
            + Marker
          </button>
        </div>
        <span className="tl-tool-spacer" />
        <div className="tl-tool-group tl-zoom">
          <button className="tl-icon-btn" title="Zoom out" onClick={() => zoomBy(1 / 1.25)} aria-label="Zoom out">−</button>
          <input
            type="range"
            min={8}
            max={200}
            step={1}
            value={Math.min(200, zoom)}
            onChange={(e) => manualZoom(Number(e.target.value))}
            aria-label="Timeline zoom"
            title={`${zoom} px per second`}
          />
          <button className="tl-icon-btn" title="Zoom in" onClick={() => zoomBy(1.25)} aria-label="Zoom in">+</button>
          <button className="tl-tool-btn" title="Fit timeline to window (Shift+Z)" onClick={fit}>
            Fit
          </button>
        </div>
      </div>

      <div className="tl-body">
        <div className="tl-headers">
          <div className="tl-ruler-corner" style={{ height: RULER_H }}>
            <span>{ed.project.fps} fps</span>
          </div>
          <div className="tl-heads-clip">
            <div className="tl-heads" ref={headsRef}>
              {rows.map((row) => {
                const { track } = row;
                return (
                  <div
                    key={track.id}
                    className={`tl-head ${ed.activeTrackId === track.id ? "active" : ""} ${track.hidden ? "is-hidden" : ""}`}
                    style={{ height: row.h }}
                    onClick={() => ed.setActiveTrackId(track.id)}
                    title={`${track.name} · ${track.kind} track`}
                  >
                    <div className="tl-head-top">
                      <span className={`tl-track-badge ${track.kind}`}>{track.name}</span>
                      <span className="tl-head-kind">{track.kind === "video" ? "Video" : track.kind === "audio" ? "Audio" : "Text"}</span>
                    </div>
                    <div className="tl-head-actions">
                      {track.kind !== "text" && (
                        <button
                          className={`tl-mini ${track.muted ? "on" : ""}`}
                          title={track.kind === "audio" || track.kind === "video" ? "Mute track" : "Mute"}
                          onClick={(e) => {
                            e.stopPropagation();
                            ed.apply((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === track.id ? { ...t, muted: !t.muted } : t)) }));
                          }}
                        >
                          M
                        </button>
                      )}
                      {track.kind !== "text" && (
                        <button
                          className={`tl-mini ${track.solo ? "on" : ""}`}
                          title="Solo track"
                          onClick={(e) => {
                            e.stopPropagation();
                            ed.apply((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === track.id ? { ...t, solo: !t.solo } : t)) }));
                          }}
                        >
                          S
                        </button>
                      )}
                      {track.kind !== "audio" && (
                        <button
                          className={`tl-mini ${track.hidden ? "on" : ""}`}
                          title={track.kind === "text" ? "Hide track" : "Hide track from preview and export"}
                          onClick={(e) => {
                            e.stopPropagation();
                            ed.apply((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === track.id ? { ...t, hidden: !t.hidden } : t)) }));
                          }}
                        >
                          {track.hidden ? "◌" : "◉"}
                        </button>
                      )}
                      <button
                        className={`tl-mini ${track.locked ? "on" : ""}`}
                        title="Lock track"
                        onClick={(e) => {
                          e.stopPropagation();
                          ed.apply((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === track.id ? { ...t, locked: !t.locked } : t)) }));
                        }}
                      >
                        {track.locked ? "🔒" : "🔓"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="tl-scroll" ref={scrollRef} onScroll={onScroll}>
          <div className="tl-content" style={{ width: contentWidth, height: RULER_H + Math.max(lanesHeight, 120) }}>
            <canvas
              ref={rulerRef}
              className="tl-ruler"
              style={{ width: contentWidth, height: RULER_H }}
              onPointerDown={onRulerDown}
              onPointerMove={onRulerMove}
              onPointerUp={onRulerUp}
              onPointerCancel={onRulerUp}
              aria-label="Timeline ruler. Drag to scrub."
            />
            <canvas
              ref={lanesRef}
              className="tl-lanes"
              style={{ width: contentWidth, height: Math.max(lanesHeight, 120) }}
              onPointerDown={onLanesDown}
              onPointerMove={onLanesMove}
              onPointerUp={onLanesUp}
              onPointerCancel={onLanesUp}
              aria-label="Timeline tracks. Drag clips to move them; drag clip edges to trim."
            />
          </div>
        </div>
      </div>

      <div className="tl-footer">
        <div className="tl-footer-hints">
          <span><b>Drag</b> move</span>
          <span><b>Edges</b> trim</span>
          <span><b>Razor</b> cut</span>
          <span><b>Shift</b> multi-select</span>
          <span><b>Ctrl/⌘ + wheel</b> zoom</span>
        </div>
        <div className="tl-master">
          <span className="tl-master-label">Master</span>
          <Meter accent={ed.settings.accent} />
        </div>
      </div>
    </section>
  );
}

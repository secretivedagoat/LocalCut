"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAudioEngine } from "@/lib/audio";
import { keyframedTransform, sourceTimeAt } from "@/lib/keyframes";
import { WebGLRenderer } from "@/lib/renderer";
import { ASPECT_SIZES, clamp, type AspectId, type Clip, type MediaAsset, type Project } from "@/lib/types";
import { fmtTime } from "@/lib/utils";
import { useEditor, usePlayback } from "./EditorContext";

type Quality = "full" | "half" | "quarter";

interface Box {
  w: number;
  h: number;
}

interface LayerBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
  rot: number;
}

interface DragState {
  mode: "move" | "scale" | "rotate";
  clipId: string;
  startX: number;
  startY: number;
  orig: { x: number; y: number; scale: number; rotation: number };
  box: LayerBox;
  started: boolean;
}

/** Timeline time at which a video clip's frame is needed, including the pre-roll used by an incoming transition. */
function videoTimelineTime(clip: Clip, project: Project, time: number): number | null {
  const track = project.tracks.find((t) => t.id === clip.trackId);
  if (!track || track.hidden) return null;
  if (time >= clip.start - 1e-6 && time < clip.start + clip.duration) return time;
  if (clip.transitionIn) {
    const siblings = project.clips.filter((c) => c.trackId === clip.trackId && c.kind !== "text").sort((a, b) => a.start - b.start);
    const idx = siblings.findIndex((c) => c.id === clip.id);
    const prev = idx > 0 ? siblings[idx - 1] : null;
    if (prev?.transitionOut) {
      const tr = prev.transitionOut;
      const dur = Math.min(tr.duration, prev.duration * 0.9, clip.duration * 0.9);
      const trStart = prev.start + prev.duration - dur;
      const adjacent = clip.start <= prev.start + prev.duration + 0.25;
      if (adjacent && time >= trStart - 1e-5 && time <= prev.start + prev.duration + 1e-5) {
        const progress = clamp((time - trStart) / Math.max(0.01, dur), 0, 1);
        if (progress > 0.0001 && progress < 0.9999) {
          return Math.min(clip.start + clip.duration - 1e-4, clip.start + (time - trStart));
        }
      }
    }
  }
  return null;
}

function computeLayerBox(clip: Clip, project: Project, assets: MediaAsset[], time: number): LayerBox {
  const local = clamp(time - clip.start, 0, clip.duration);
  const tf = keyframedTransform(clip, local);
  const stageW = project.width;
  const stageH = project.height;
  let baseW = stageW;
  let baseH = stageH;
  if (clip.kind !== "text") {
    const asset = assets.find((a) => a.id === clip.assetId);
    const srcAspect = asset && asset.width > 0 && asset.height > 0 ? asset.width / asset.height : stageW / stageH;
    const stageAspect = stageW / stageH;
    if (srcAspect > stageAspect) {
      baseW = stageW;
      baseH = stageW / srcAspect;
    } else {
      baseH = stageH;
      baseW = stageH * srcAspect;
    }
  }
  return {
    cx: stageW / 2 + tf.x,
    cy: stageH / 2 + tf.y,
    w: Math.abs(baseW * (tf.scale / 100)),
    h: Math.abs(baseH * (tf.scale / 100)),
    rot: (tf.rotation * Math.PI) / 180,
  };
}

function rotatePoint(x: number, y: number, cx: number, cy: number, angle: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

function clipToDisplay(box: LayerBox, project: Project, display: Box): LayerBox {
  const k = display.w / project.width;
  return { cx: box.cx * k, cy: box.cy * k, w: box.w * k, h: box.h * k, rot: box.rot };
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  display: Box,
  project: Project,
  assets: MediaAsset[],
  clip: Clip | null,
  time: number,
  showGizmo: boolean,
  safeZones: boolean,
  accent: string,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, display.w, display.h);

  if (safeZones) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1;
    for (const pct of [0.9, 0.8]) {
      const w = display.w * pct;
      const h = display.h * pct;
      ctx.strokeRect((display.w - w) / 2, (display.h - h) / 2, w, h);
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.moveTo(display.w / 2, 0);
    ctx.lineTo(display.w / 2, display.h);
    ctx.moveTo(0, display.h / 2);
    ctx.lineTo(display.w, display.h / 2);
    ctx.stroke();
    ctx.restore();
  }

  if (!clip || !showGizmo || clip.kind === "audio") return;
  const stageBox = computeLayerBox(clip, project, assets, time);
  const b = clipToDisplay(stageBox, project, display);
  ctx.save();
  ctx.translate(b.cx, b.cy);
  ctx.rotate(b.rot);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  const handles: [number, number][] = [
    [-b.w / 2, -b.h / 2],
    [b.w / 2, -b.h / 2],
    [b.w / 2, b.h / 2],
    [-b.w / 2, b.h / 2],
  ];
  for (const [hx, hy] of handles) {
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(hx - 5, hy - 5, 10, 10);
    ctx.fill();
    ctx.stroke();
  }
  // Rotation handle above the top edge.
  ctx.beginPath();
  ctx.moveTo(0, -b.h / 2);
  ctx.lineTo(0, -b.h / 2 - 26);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -b.h / 2 - 32, 6, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function overlayHit(
  px: number,
  py: number,
  b: LayerBox,
): { mode: DragState["mode"] | "inside" | null } {
  const [rx, ry] = rotatePoint(px, py, b.cx, b.cy, -b.rot);
  const lx = rx - b.cx;
  const ly = ry - b.cy;
  const corners: [number, number][] = [
    [-b.w / 2, -b.h / 2],
    [b.w / 2, -b.h / 2],
    [b.w / 2, b.h / 2],
    [-b.w / 2, b.h / 2],
  ];
  for (const [cx, cy] of corners) {
    if (Math.hypot(lx - cx, ly - cy) <= 11) return { mode: "scale" };
  }
  if (Math.hypot(lx, ly - (-b.h / 2 - 32)) <= 12) return { mode: "rotate" };
  if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return { mode: "move" };
  return { mode: null };
}

export function PreviewStage({ safeZones, onToggleSafeZones }: { safeZones: boolean; onToggleSafeZones: () => void }) {
  const ed = useEditor();
  const { playing, time } = usePlayback();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const renderErrorRef = useRef(false);
  const videosRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const playAnchorRef = useRef<{ perf: number; time: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [display, setDisplay] = useState<Box>({ w: 640, h: 360 });
  const [quality, setQuality] = useState<Quality>("full");
  const [glError, setGlError] = useState<string | null>(null);
  const [gpu, setGpu] = useState("");
  const [fullscreen, setFullscreen] = useState(false);

  const stateRef = useRef({ project: ed.project, assets: ed.assets, buffers: ed.buffers, selectedClip: ed.selectedClip, tool: ed.tool, settings: ed.settings, quality, safeZones, display });
  stateRef.current = { project: ed.project, assets: ed.assets, buffers: ed.buffers, selectedClip: ed.selectedClip, tool: ed.tool, settings: ed.settings, quality, safeZones, display };
  const edRef = useRef(ed);
  edRef.current = ed;

  // Fit the stage into the available area while keeping the project aspect ratio.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      const availW = Math.max(120, rect.width - 28);
      const availH = Math.max(80, rect.height - 28);
      const aspect = edRef.current.project.width / Math.max(1, edRef.current.project.height);
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      setDisplay({ w: Math.max(40, Math.floor(w)), h: Math.max(40, Math.floor(h)) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Create the WebGL2 renderer once.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: WebGLRenderer | null = null;
    try {
      renderer = new WebGLRenderer(canvas);
      rendererRef.current = renderer;
      setGpu(renderer.getDiagnostics());
      setGlError(null);
    } catch (err) {
      setGlError(err instanceof Error ? err.message : "WebGL2 is not available in this browser.");
    }
    return () => {
      rendererRef.current = null;
      if (renderer) renderer.dispose();
    };
  }, []);

  // Create / remove hidden video elements that feed each video clip.
  useEffect(() => {
    const renderer = rendererRef.current;
    const videoClips = ed.project.clips.filter((c) => c.kind === "video" && c.assetId);
    const byId = new Map(ed.assets.map((a) => [a.id, a]));
    const needed = new Map<string, MediaAsset>();
    for (const clip of videoClips) {
      const asset = clip.assetId ? byId.get(clip.assetId) : undefined;
      if (asset) needed.set(clip.id, asset);
    }
    const map = videosRef.current;
    for (const [clipId, video] of Array.from(map.entries())) {
      const stillThere = needed.has(clipId);
      const existingAssetId = video.dataset.assetId;
      const wantedAsset = needed.get(clipId);
      if (!stillThere || (wantedAsset && existingAssetId !== wantedAsset.id)) {
        try {
          video.pause();
          video.removeAttribute("src");
          video.load();
        } catch {
          // ignore
        }
        renderer?.setVideo(clipId, null);
        map.delete(clipId);
      }
    }
    for (const [clipId, asset] of needed) {
      if (map.has(clipId)) continue;
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      video.dataset.assetId = asset.id;
      video.src = asset.url;
      video.addEventListener("loadeddata", () => {
        video.pause();
      });
      map.set(clipId, video);
      renderer?.setVideo(clipId, video);
    }
  }, [ed.project.clips, ed.assets, glError]);

  // Start / stop audio + set the playback anchor.
  useEffect(() => {
    const engine = getAudioEngine();
    if (playing) {
      const anchor = { perf: performance.now(), time: edRef.current.getTime() };
      playAnchorRef.current = anchor;
      const st = stateRef.current;
      void engine
        .play(st.project, st.buffers, anchor.time, (assetId) => st.assets.find((a) => a.id === assetId)?.duration ?? 0)
        .catch(() => undefined);
    } else {
      playAnchorRef.current = null;
      engine.stop();
    }
  }, [playing]);

  // Main loop: clock, video seeking, WebGL render, overlay drawing.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const st = stateRef.current;
      const edNow = edRef.current;
      const renderer = rendererRef.current;
      const engine = getAudioEngine();
      let t = edNow.getTime();

      if (playing) {
        const anchor = playAnchorRef.current;
        if (anchor) {
          const perfT = anchor.time + (performance.now() - anchor.perf) / 1000;
          if (Math.abs(t - perfT) > 0.3) {
            // The user scrubbed during playback: re-anchor and restart the audio clock.
            anchor.perf = performance.now();
            anchor.time = t;
            void engine.play(st.project, st.buffers, t, () => 0).catch(() => undefined);
          }
          const audioT = engine.timelineTimeNow();
          const expected = anchor.time + (performance.now() - anchor.perf) / 1000;
          t = audioT != null && !Number.isNaN(audioT) && Math.abs(audioT - expected) < 0.5 ? audioT : expected;
        }
        const end = st.project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
        if (end > 0 && t >= end) {
          t = end;
          edNow.setPlaying(false);
          edNow.seek(end);
        } else {
          edNow.seek(t);
        }
      }

      // Sync hidden videos with the timeline and transitions.
      const byId = new Map(st.assets.map((a) => [a.id, a]));
      for (const clip of st.project.clips) {
        if (clip.kind !== "video") continue;
        const video = videosRef.current.get(clip.id);
        if (!video) continue;
        const asset = clip.assetId ? byId.get(clip.assetId) : undefined;
        const neededAt = asset ? videoTimelineTime(clip, st.project, t) : null;
        if (neededAt == null || !asset) {
          if (!video.paused) video.pause();
          continue;
        }
        const local = clamp(neededAt - clip.start, 0, clip.duration);
        const src = sourceTimeAt(clip, local, asset.duration);
        if (playing) {
          if (Math.abs(video.currentTime - src) > 0.22 && video.readyState >= 1) {
            try {
              video.currentTime = src;
            } catch {
              // ignore
            }
          }
          if (video.paused) void video.play().catch(() => undefined);
        } else {
          if (!video.paused) video.pause();
          if (video.readyState >= 1 && Math.abs(video.currentTime - src) > 0.015) {
            try {
              video.currentTime = src;
            } catch {
              // ignore
            }
          }
        }
      }

      if (renderer) {
        const dprCap = Math.min(2, window.devicePixelRatio || 1);
        const factor = st.quality === "full" ? 1 : st.quality === "half" ? 0.5 : 0.25;
        const aspect = st.project.width / Math.max(1, st.project.height);
        let rw = Math.round(st.display.w * dprCap * factor);
        rw = clamp(rw, 192, 2560);
        const rh = Math.max(2, Math.round(rw / aspect));
        rw = Math.max(2, Math.round(rh * aspect));
        try {
          renderer.renderFrame(st.project, t, st.assets, { width: rw, height: rh });
        } catch (err) {
          // Surface the first render failure instead of showing a silent black frame.
          if (!renderErrorRef.current) {
            renderErrorRef.current = true;
            setGlError(err instanceof Error ? err.message : "The WebGL preview could not render this frame.");
          }
        }
      }

      const overlay = overlayRef.current;
      if (overlay) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const ow = Math.max(2, Math.round(st.display.w * dpr));
        const oh = Math.max(2, Math.round(st.display.h * dpr));
        if (overlay.width !== ow || overlay.height !== oh) {
          overlay.width = ow;
          overlay.height = oh;
        }
        const ctx = overlay.getContext("2d");
        if (ctx) {
          drawOverlay(ctx, dpr, st.display, st.project, st.assets, st.selectedClip, t, st.tool === "select", st.safeZones, st.settings.accent);
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    if (captionRef.current) captionRef.current.textContent = fmtTime(time, ed.project.fps);
  }, [time, ed.project.fps]);

  const setAspect = useCallback(
    (id: AspectId) => {
      ed.apply((p) => {
        if (id === "custom") return { ...p, aspect: "custom" };
        const size = ASPECT_SIZES[id];
        return { ...p, aspect: id, width: size.width, height: size.height };
      });
    },
    [ed],
  );

  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current?.parentElement;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => undefined);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const clip = edRef.current.selectedClip;
      if (!clip || clip.kind === "audio") {
        edRef.current.select([]);
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const st = stateRef.current;
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const stageBox = computeLayerBox(clip, st.project, st.assets, edRef.current.getTime());
      const b = clipToDisplay(stageBox, st.project, st.display);
      const hit = overlayHit(px, py, b);
      if (hit.mode === "move" || hit.mode === "scale" || hit.mode === "rotate") {
        dragRef.current = {
          mode: hit.mode,
          clipId: clip.id,
          startX: px,
          startY: py,
          orig: { x: clip.transform.x, y: clip.transform.y, scale: clip.transform.scale, rotation: clip.transform.rotation },
          box: stageBox,
          started: false,
        };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic or already released pointers need no capture.
        }
      } else if (hit.mode === null) {
        edRef.current.select([]);
      }
      e.preventDefault();
    },
    [],
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const drag = dragRef.current;
    const edNow = edRef.current;
    if (!drag) {
      const clip = edNow.selectedClip;
      if (clip && clip.kind !== "audio") {
        const st = stateRef.current;
        const stageBox = computeLayerBox(clip, st.project, st.assets, edNow.getTime());
        const hit = overlayHit(px, py, clipToDisplay(stageBox, st.project, st.display));
        e.currentTarget.style.cursor = hit.mode === "move" ? "move" : hit.mode === "scale" ? "nwse-resize" : hit.mode === "rotate" ? "grab" : "default";
      } else {
        e.currentTarget.style.cursor = "default";
      }
      return;
    }
    const st = stateRef.current;
    const dxDisp = px - drag.startX;
    const dyDisp = py - drag.startY;
    if (!drag.started) {
      if (Math.hypot(dxDisp, dyDisp) < 2) return;
      edNow.beginGesture();
      drag.started = true;
    }
    const k = st.display.w / st.project.width; // display px per stage px
    const displayBox = clipToDisplay(drag.box, st.project, st.display);
    const transform = { x: drag.orig.x, y: drag.orig.y, scale: drag.orig.scale, rotation: drag.orig.rotation };
    if (drag.mode === "move") {
      const threshold = 9 / k;
      let nx = drag.orig.x + dxDisp / k;
      let ny = drag.orig.y + dyDisp / k;
      if (Math.abs(nx) < threshold) nx = 0;
      if (Math.abs(ny) < threshold) ny = 0;
      transform.x = Math.round(nx);
      transform.y = Math.round(ny);
    } else if (drag.mode === "scale") {
      const d0 = Math.max(8, Math.hypot(drag.startX - displayBox.cx, drag.startY - displayBox.cy));
      const d1 = Math.hypot(px - displayBox.cx, py - displayBox.cy);
      transform.scale = clamp(Math.round(drag.orig.scale * (d1 / d0) * 10) / 10, 5, 1000);
    } else {
      const a0 = Math.atan2(drag.startY - displayBox.cy, drag.startX - displayBox.cx);
      const a1 = Math.atan2(py - displayBox.cy, px - displayBox.cx);
      let deg = drag.orig.rotation + ((a1 - a0) * 180) / Math.PI;
      for (const snapAngle of [-180, -90, 0, 90, 180]) {
        if (Math.abs(deg - snapAngle) < 3) deg = snapAngle;
      }
      transform.rotation = Math.round(deg * 10) / 10;
    }
    edNow.live((proj) => ({
      ...proj,
      clips: proj.clips.map((c) => (c.id === drag.clipId ? { ...c, transform: { ...c.transform, ...transform } } : c)),
    }));
  }, []);

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  }, []);

  const contentEnd = useMemo(() => ed.project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0), [ed.project.clips]);
  const aspectLabel = ed.project.aspect === "custom" ? `${ed.project.width}:${ed.project.height}` : ed.project.aspect;

  return (
    <section className="pv-panel" aria-label="Preview stage">
      <div className="pv-stage-wrap" ref={wrapRef}>
        <div className="pv-box" style={{ width: display.w, height: display.h }}>
          <canvas ref={canvasRef} className="pv-webgl" width={display.w} height={display.h} aria-label="Program monitor" />
          <canvas
            ref={overlayRef}
            className="pv-overlay"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ pointerEvents: ed.selectedClip && ed.selectedClip.kind !== "audio" ? "auto" : "none" }}
          />
          {glError && (
            <div className="pv-gl-error">
              <strong>WebGL2 preview is unavailable.</strong>
              <span>{glError} Try a recent Chrome, Edge, Firefox or Safari with hardware acceleration enabled.</span>
            </div>
          )}
          {contentEnd <= 0.05 && !glError && (
            <div className="pv-empty">
              <span className="pv-empty-kicker">Program monitor</span>
              <strong>Your canvas is ready.</strong>
              <span>Drop media into the Media tab, add a title from Text, or open Air Control and load the demo project.</span>
            </div>
          )}
          {ed.tool === "razor" && <div className="pv-tool-chip">Razor tool active — cut clips in the timeline</div>}
        </div>
      </div>
      <div className="pv-transport">
        <div className="pv-transport-left">
          <button className="pv-icon-btn" title="Go to start (Home)" onClick={() => ed.seek(0)} aria-label="Go to start">⏮</button>
          <button className="pv-icon-btn" title="Previous frame (Left arrow)" onClick={() => ed.seek(ed.getTime() - 1 / ed.project.fps)} aria-label="Previous frame">◀</button>
          <button
            className="pv-play-btn"
            onClick={() => ed.togglePlay()}
            title={playing ? "Pause (Space)" : "Play (Space)"}
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <button className="pv-icon-btn" title="Next frame (Right arrow)" onClick={() => ed.seek(ed.getTime() + 1 / ed.project.fps)} aria-label="Next frame">▶</button>
          <button className="pv-icon-btn" title="Go to end (End)" onClick={() => ed.seek(contentEnd)} aria-label="Go to end">⏭</button>
        </div>
        <div className="pv-timecode" title="Current time / timeline duration">
          <span ref={captionRef}>00:00:00:00</span>
          <i>/</i>
          <span>{fmtTime(contentEnd, ed.project.fps)}</span>
        </div>
        <div className="pv-transport-right">
          <label className="pv-select" title="Aspect ratio">
            <span className="sr-only">Aspect ratio</span>
            <select value={ed.project.aspect} onChange={(e) => setAspect(e.target.value as AspectId)}>
              <option value="16:9">16:9 · Landscape</option>
              <option value="9:16">9:16 · Vertical</option>
              <option value="1:1">1:1 · Square</option>
              <option value="4:5">4:5 · Portrait</option>
              <option value="21:9">21:9 · Cinematic</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          <label className="pv-select" title="Preview quality">
            <span className="sr-only">Preview quality</span>
            <select value={quality} onChange={(e) => setQuality(e.target.value as Quality)}>
              <option value="full">Full quality</option>
              <option value="half">Half quality</option>
              <option value="quarter">Quarter quality</option>
            </select>
          </label>
          <button className={`pv-chip-btn ${safeZones ? "active" : ""}`} onClick={onToggleSafeZones} title="Toggle title-safe guides">Safe zones</button>
          <button className="pv-chip-btn" onClick={toggleFullscreen} title="Fullscreen preview">{fullscreen ? "Exit full" : "Fullscreen"}</button>
          <span className="pv-meta" title={`${gpu || "WebGL2"} · ${ed.project.width}×${ed.project.height} · ${aspectLabel}`}>
            {ed.project.width}×{ed.project.height}
          </span>
        </div>
      </div>
    </section>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { exportProject, resolutionSize, type ExportResult } from "@/lib/export";
import type { ExportOptions } from "@/lib/types";
import { clamp } from "@/lib/types";
import { downloadBlob, fmtBytes, fmtShort } from "@/lib/utils";
import { useEditor } from "./EditorContext";

const FORMATS: { id: ExportOptions["format"]; name: string; desc: string; tag: string }[] = [
  { id: "mp4", name: "MP4", desc: "H.264 video + AAC audio. Plays everywhere.", tag: "Recommended" },
  { id: "webm", name: "WebM", desc: "VP9 video + Opus audio for the open web.", tag: "Small files" },
  { id: "mov", name: "MOV", desc: "QuickTime container with H.264 + AAC.", tag: "Editing" },
  { id: "gif", name: "GIF", desc: "Looping animation with a custom palette.", tag: "Loops" },
  { id: "wav", name: "WAV", desc: "Uncompressed 48 kHz stereo audio mixdown.", tag: "Audio" },
  { id: "mp3", name: "MP3", desc: "320 kbps stereo audio mixdown.", tag: "Audio" },
];

function crfFromBitrate(mbps: number): number {
  return clamp(Math.round(32 - Math.log2(Math.max(1, mbps)) * 2.2), 14, 36);
}

export function ExportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ed = useEditor();
  const edRef = useRef(ed);
  edRef.current = ed;
  const [format, setFormat] = useState<ExportOptions["format"]>("mp4");
  const [resolution, setResolution] = useState<ExportOptions["resolution"]>("1080p");
  const [fps, setFps] = useState<ExportOptions["fps"]>(30);
  const [crf, setCrf] = useState(24);
  const [fileName, setFileName] = useState("");
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{ stage: string; ratio: number; detail?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(ExportResult & { url: string }) | null>(null);
  const cancelRef = useRef(false);
  const resultUrlRef = useRef<string | null>(null);

  const resetResult = () => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
  };

  useEffect(() => {
    if (!open) return;
    const s = edRef.current.settings;
    setResolution(s.defaultResolution);
    setFps(s.defaultFps);
    setCrf(crfFromBitrate(s.defaultBitrate));
    setFileName(edRef.current.project.title);
    setError(null);
    setProgress(null);
    cancelRef.current = false;
    return () => {
      // Keep the dialog from leaving an object URL behind when it is dismissed.
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  // Escape closes the dialog (only when no export is running).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !exporting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, exporting, onClose]);

  const duration = useMemo(() => {
    const p = ed.project;
    const end = p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
    return Math.max(0.2, end || Math.min(p.duration, 30));
  }, [ed.project]);

  const audioOnly = format === "wav" || format === "mp3";
  const outSize = useMemo(() => resolutionSize(ed.project, resolution), [ed.project, resolution]);

  const close = useCallback(() => {
    if (exporting) return;
    resetResult();
    onClose();
  }, [exporting, onClose]);

  const start = async () => {
    if (exporting) return;
    setError(null);
    resetResult();
    cancelRef.current = false;
    setExporting(true);
    setProgress({ stage: "Starting export…", ratio: 0 });
    const options: ExportOptions = { format, resolution, fps, crf, fileName: fileName.trim() || ed.project.title };
    try {
      const res = await exportProject({
        project: ed.project,
        assets: ed.assets,
        buffers: ed.buffers,
        options,
        template: ed.settings.fileTemplate,
        onProgress: (p) => setProgress(p),
        shouldCancel: () => cancelRef.current,
      });
      const url = URL.createObjectURL(res.blob);
      resultUrlRef.current = url;
      setResult({ ...res, url });
      downloadBlob(res.blob, res.fileName);
      edRef.current.notify(`Export finished: ${res.fileName} (${fmtBytes(res.bytes)}). Saved by your browser.`, "ok");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Export failed.";
      if (/cancel/i.test(message)) {
        edRef.current.notify("Export cancelled.", "info");
        setProgress(null);
      } else {
        setError(message);
      }
    } finally {
      setExporting(false);
    }
  };

  if (!open) return null;

  const pct = Math.round((progress?.ratio ?? 0) * 100);
  const bitrateMbps = ed.settings.defaultBitrate;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal-card export-modal" role="dialog" aria-modal="true" aria-label="Export your project">
        <div className="modal-head">
          <div>
            <h3>Export</h3>
            <p>Rendered and encoded on this device with WebGL2 and FFmpeg.wasm. Nothing is uploaded.</p>
          </div>
          <button className="modal-x" onClick={close} disabled={exporting} aria-label="Close export">✕</button>
        </div>
        <div className="modal-body export-body">
          <section className="exp-section">
            <h4>Format</h4>
            <div className="exp-formats">
              {FORMATS.map((f) => (
                <button key={f.id} className={`exp-format ${format === f.id ? "active" : ""}`} onClick={() => !exporting && setFormat(f.id)} disabled={exporting}>
                  <span className="exp-format-top">
                    <strong>{f.name}</strong>
                    <i>{f.tag}</i>
                  </span>
                  <em>{f.desc}</em>
                </button>
              ))}
            </div>
          </section>

          <section className="exp-section">
            <h4>Output</h4>
            <div className="exp-grid">
              {!audioOnly && (
                <label className="exp-field">
                  <span>Resolution</span>
                  <select value={resolution} onChange={(e) => setResolution(e.target.value as ExportOptions["resolution"])} disabled={exporting}>
                    <option value="source">Match project ({ed.project.width}×{ed.project.height})</option>
                    <option value="720p">720p · 1280 wide class</option>
                    <option value="1080p">1080p · Full HD</option>
                    <option value="1440p">1440p · QHD</option>
                    <option value="4k">4K · Ultra HD</option>
                  </select>
                </label>
              )}
              {!audioOnly && format !== "gif" && (
                <label className="exp-field">
                  <span>Frame rate</span>
                  <select value={String(fps)} onChange={(e) => setFps(Number(e.target.value) as ExportOptions["fps"])} disabled={exporting}>
                    <option value="24">24 fps</option>
                    <option value="30">30 fps</option>
                    <option value="60">60 fps</option>
                  </select>
                </label>
              )}
              {audioOnly && (
                <label className="exp-field">
                  <span>Audio source</span>
                  <span className="exp-static">All audible audio and video tracks, mixed down</span>
                </label>
              )}
              <label className="exp-field exp-field-wide">
                <span>File name</span>
                <input type="text" value={fileName} onChange={(e) => setFileName(e.target.value)} disabled={exporting} placeholder={ed.project.title} />
              </label>
            </div>
            {!audioOnly && format !== "gif" && (
              <label className="exp-quality">
                <span className="exp-quality-head">
                  <span>Quality (CRF)</span>
                  <b>{crf <= 18 ? "Near lossless" : crf <= 23 ? "Excellent" : crf <= 28 ? "Balanced" : "Small file"} · {crf}</b>
                </span>
                <input type="range" min={14} max={40} step={1} value={crf} onChange={(e) => setCrf(Number(e.target.value))} disabled={exporting} aria-label="Quality CRF" />
                <em>Lower is better quality and a bigger file. The default comes from your {bitrateMbps} Mbps target in Customize → Export.</em>
              </label>
            )}
            <div className="exp-summary">
              {audioOnly ? (
                <span>Audio only · {duration.toFixed(1)}s stereo mixdown · 48 kHz · {format === "mp3" ? "320 kbps" : "16-bit PCM"}</span>
              ) : format === "gif" ? (
                <span>GIF loop · up to 640 px · {fps} fps · {duration.toFixed(1)}s · no audio</span>
              ) : (
                <span>Up to {outSize.width}×{outSize.height} · {fps} fps · {duration.toFixed(1)}s · {ed.project.clips.length} clips · ~{fmtShort(duration)}</span>
              )}
            </div>
          </section>

          {error && (
            <div className="exp-error" role="alert">
              <strong>Export did not finish</strong>
              <span>{error}</span>
            </div>
          )}

          {exporting && progress && (
            <div className="exp-progress" role="status" aria-live="polite">
              <div className="exp-progress-head">
                <strong>{progress.stage}</strong>
                <span>{pct}%</span>
              </div>
              <div className="exp-bar">
                <i style={{ width: `${pct}%` }} />
              </div>
              {progress.detail && <em>{progress.detail}</em>}
              <p>The encoder runs in a background worker. Keep this tab open until the export finishes.</p>
            </div>
          )}

          {result && !exporting && (
            <div className="exp-result" role="status">
              <div>
                <strong>Ready · {result.fileName}</strong>
                <span>{fmtBytes(result.bytes)} · {result.mime} · encoder: {result.encoder}</span>
              </div>
              <a className="btn-accent" href={result.url} download={result.fileName}>
                Download again
              </a>
            </div>
          )}

          <p className="exp-hint">
            First export downloads the open-source FFmpeg engine to your browser cache (about 30 MB per core). Later exports start instantly.
          </p>
        </div>
        <div className="modal-foot">
          <span className="modal-note">Local export · {FORMATS.find((f) => f.id === format)?.name}</span>
          <div className="modal-foot-btns">
            {exporting ? (
              <button className="btn-secondary" onClick={() => { cancelRef.current = true; setProgress((p) => (p ? { ...p, stage: "Stopping after the current step…" } : p)); }}>
                Cancel export
              </button>
            ) : (
              <button className="btn-secondary" onClick={close}>Close</button>
            )}
            <button className="btn-accent" onClick={() => void start()} disabled={exporting || ed.project.clips.length === 0} title={ed.project.clips.length === 0 ? "Add clips to the timeline first" : "Start the local export"}>
              {exporting ? "Exporting…" : result ? "Export again" : `Export ${FORMATS.find((f) => f.id === format)?.name}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

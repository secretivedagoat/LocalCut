"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { audioBufferToWav, computePeaks, getAudioEngine } from "@/lib/audio";
import { createDemoProject } from "@/lib/demo";
import { createAssetFromBlob, createAssetFromFile, generateFilmstrip } from "@/lib/media";
import { parseSubtitles } from "@/lib/subtitles";
import {
  FONTS_CHANGED_EVENT,
  PRESETS_CHANGED_EVENT,
  SETTINGS_CHANGED_EVENT,
  deleteCustomPreset as deleteStoredPreset,
  importPresetFile,
  loadCustomFonts,
  loadCustomPresets,
  loadSettings,
  saveCustomPreset as saveStoredPreset,
  saveSettings,
  takeHandoffFiles,
  type CustomPresetCollection,
  type ImportResult,
  type PresetKind,
} from "@/lib/storage";
import {
  clamp,
  createEmptyProject,
  uid,
  type FontEntry,
  type MediaAsset,
  type Project,
  type StudioSettings,
  type TextPreset,
} from "@/lib/types";
import {
  addTrack as addTrackOp,
  assetDurationMap,
  buildTextClip,
  chooseTrack,
  clipFromAsset,
  deleteClips,
  duplicateClips,
  removeTrack as removeTrackOp,
  splitProjectAt,
  timelineLength,
} from "./ops";

export type StudioTool = "select" | "razor";

export interface ToastMessage {
  id: number;
  text: string;
  tone: "info" | "ok" | "warn" | "error";
}

interface DocState {
  project: Project;
  past: Project[];
  future: Project[];
}

interface EditorContextValue {
  project: Project;
  assets: MediaAsset[];
  buffers: Record<string, AudioBuffer>;
  peaks: Record<string, Float32Array>;
  filmstrips: Record<string, string[]>;
  selection: string[];
  selectedClip: import("@/lib/types").Clip | null;
  selectedClips: import("@/lib/types").Clip[];
  activeTrackId: string | null;
  setActiveTrackId: (id: string | null) => void;
  select: (ids: string[], additive?: boolean) => void;
  settings: StudioSettings;
  updateSettings: (patch: Partial<StudioSettings>) => void;
  fonts: FontEntry[];
  customPresets: CustomPresetCollection;
  refreshFonts: () => Promise<void>;
  refreshPresets: () => void;
  addCustomPreset: <K extends PresetKind>(kind: K, item: CustomPresetCollection[K][number]) => void;
  removeCustomPreset: (kind: PresetKind, id: string) => void;
  importPresetJson: (file: File, targetKind?: PresetKind) => Promise<ImportResult>;
  snap: boolean;
  setSnap: (v: boolean) => void;
  tool: StudioTool;
  setTool: (tool: StudioTool) => void;
  zoom: number;
  setZoom: (pxPerSec: number) => void;
  fitSignal: number;
  requestFit: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  apply: (updater: (project: Project) => Project, opts?: { history?: boolean; select?: string[] | null }) => void;
  live: (updater: (project: Project) => Project) => void;
  beginGesture: () => void;
  notify: (text: string, tone?: ToastMessage["tone"]) => void;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
  busy: { label: string; ratio: number } | null;
  loadDemo: () => Promise<void>;
  importFiles: (files: File[], opts?: { autoAdd?: boolean; at?: number }) => Promise<MediaAsset[]>;
  importSubtitleFile: (file: File) => Promise<number>;
  addAssetToTimeline: (assetId: string, opts?: { at?: number; trackId?: string; inPoint?: number; duration?: number }) => string | null;
  addTextClip: (preset: TextPreset | null, at?: number) => string | null;
  addAudioBufferAsClip: (buffer: AudioBuffer, name?: string, origin?: MediaAsset["origin"]) => Promise<MediaAsset | null>;
  removeAsset: (assetId: string) => void;
  splitAtPlayhead: () => void;
  deleteSelected: (ripple?: boolean) => void;
  duplicateSelected: () => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  clipboardCount: number;
  toggleLink: () => void;
  addTrack: (kind: import("@/lib/types").TrackKind) => void;
  removeTrack: (trackId: string) => void;
  togglePlay: () => void;
  setPlaying: (playing: boolean) => void;
  seek: (time: number) => void;
  getTime: () => number;
  getDuration: () => number;
}

interface PlaybackValue {
  time: number;
  playing: boolean;
}

const EditorContext = createContext<EditorContextValue | null>(null);
const PlaybackContext = createContext<PlaybackValue>({ time: 0, playing: false });

export function useEditor(): EditorContextValue {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error("useEditor must be used inside <EditorProvider>.");
  return ctx;
}

export function usePlayback(): PlaybackValue {
  return useContext(PlaybackContext);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function expandLinked(project: Project, ids: string[]): string[] {
  const out = new Set(ids);
  const links = new Set<string>();
  for (const id of ids) {
    const c = project.clips.find((x) => x.id === id);
    if (c?.linkedId) links.add(c.linkedId);
  }
  if (links.size > 0) {
    for (const c of project.clips) if (c.linkedId && links.has(c.linkedId)) out.add(c.id);
  }
  return project.clips.filter((c) => out.has(c.id)).map((c) => c.id);
}

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [doc, setDoc] = useState<DocState>(() => ({ project: createEmptyProject(), past: [], future: [] }));
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [buffers, setBuffers] = useState<Record<string, AudioBuffer>>({});
  const [peaks, setPeaks] = useState<Record<string, Float32Array>>({});
  const [filmstrips, setFilmstrips] = useState<Record<string, string[]>>({});
  const [selection, setSelection] = useState<string[]>([]);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [settings, setSettings] = useState<StudioSettings>(() => loadSettings());
  const [fonts, setFonts] = useState<FontEntry[]>([]);
  const [customPresets, setCustomPresets] = useState<CustomPresetCollection>(() => loadCustomPresets());
  const [snap, setSnap] = useState(true);
  const [tool, setTool] = useState<StudioTool>("select");
  const [zoom, setZoomState] = useState(52);
  const [fitSignal, setFitSignal] = useState(0);
  const [busy, setBusy] = useState<{ label: string; ratio: number } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [clipboardCount, setClipboardCount] = useState(0);
  const [time, setTimeState] = useState(0);
  const [playing, setPlayingState] = useState(false);

  const clipboardRef = useRef<import("@/lib/types").Clip[]>([]);
  const toastIdRef = useRef(1);
  const projectRef = useRef(doc.project);
  const assetsRef = useRef(assets);
  const buffersRef = useRef(buffers);
  const selectionRef = useRef(selection);
  const activeTrackRef = useRef(activeTrackId);
  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const settingsRef = useRef(settings);

  projectRef.current = doc.project;
  assetsRef.current = assets;
  buffersRef.current = buffers;
  selectionRef.current = selection;
  activeTrackRef.current = activeTrackId;
  settingsRef.current = settings;

  const notify = useCallback((text: string, tone: ToastMessage["tone"] = "info") => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const seek = useCallback((next: number) => {
    const max = timelineLength(projectRef.current);
    const t = clamp(Number.isFinite(next) ? next : 0, 0, max);
    timeRef.current = t;
    setTimeState(t);
  }, []);

  const getTime = useCallback(() => timeRef.current, []);

  const getDuration = useCallback(() => {
    const p = projectRef.current;
    const end = p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
    return Math.max(1, end > 0 ? end : Math.min(p.duration, 30));
  }, []);

  const apply = useCallback((updater: (project: Project) => Project, opts?: { history?: boolean; select?: string[] | null }) => {
    setDoc((d) => {
      const next = updater(d.project);
      if (next === d.project) return d;
      const stamped = { ...next, updatedAt: Date.now() };
      if (opts?.history === false) return { ...d, project: stamped };
      return { project: stamped, past: [...d.past.slice(-49), d.project], future: [] };
    });
    if (opts?.select) setSelection(expandLinked(updater(projectRef.current), opts.select));
  }, []);

  const live = useCallback((updater: (project: Project) => Project) => {
    setDoc((d) => {
      const next = updater(d.project);
      if (next === d.project) return d;
      return { ...d, project: { ...next, updatedAt: Date.now() } };
    });
  }, []);

  const beginGesture = useCallback(() => {
    setDoc((d) => {
      const last = d.past[d.past.length - 1];
      // Avoid stacking identical snapshots when a control is focused but not changed.
      if (last && JSON.stringify(last) === JSON.stringify(d.project)) return d;
      return { project: d.project, past: [...d.past.slice(-49), clone(d.project)], future: [] };
    });
  }, []);

  const undo = useCallback(() => {
    setDoc((d) => {
      if (d.past.length === 0) return d;
      const previous = d.past[d.past.length - 1];
      return { project: previous, past: d.past.slice(0, -1), future: [d.project, ...d.future].slice(0, 50) };
    });
  }, []);

  const redo = useCallback(() => {
    setDoc((d) => {
      if (d.future.length === 0) return d;
      const next = d.future[0];
      return { project: next, past: [...d.past.slice(-49), d.project], future: d.future.slice(1) };
    });
  }, []);

  const select = useCallback((ids: string[], additive = false) => {
    setSelection((prev) => {
      const merged = additive ? Array.from(new Set([...prev, ...ids])) : ids;
      return expandLinked(projectRef.current, merged);
    });
  }, []);

  // Keep selection and playhead valid when the project changes (undo, delete, demo load).
  useEffect(() => {
    const valid = selection.filter((id) => doc.project.clips.some((c) => c.id === id));
    if (valid.length !== selection.length) setSelection(valid);
    const lp = timelineLength(doc.project);
    if (timeRef.current > lp) {
      timeRef.current = lp;
      setTimeState(lp);
    }
  }, [doc.project, selection]);

  const updateSettings = useCallback((patch: Partial<StudioSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch, shortcuts: { ...prev.shortcuts, ...(patch.shortcuts ?? {}) } };
      saveSettings(next);
      return next;
    });
  }, []);

  const refreshFonts = useCallback(async () => {
    const list = await loadCustomFonts();
    setFonts(list);
  }, []);

  const refreshPresets = useCallback(() => {
    setCustomPresets(loadCustomPresets());
  }, []);

  const addCustomPreset = useCallback(<K extends PresetKind>(kind: K, item: CustomPresetCollection[K][number]) => {
    saveStoredPreset(kind, item);
    setCustomPresets(loadCustomPresets());
  }, []);

  const removeCustomPreset = useCallback((kind: PresetKind, id: string) => {
    deleteStoredPreset(kind, id);
    setCustomPresets(loadCustomPresets());
  }, []);

  const importPresetJson = useCallback(async (file: File, targetKind?: PresetKind): Promise<ImportResult> => {
    const result = await importPresetFile(file, targetKind);
    setCustomPresets(loadCustomPresets());
    return result;
  }, []);

  const requestFit = useCallback(() => setFitSignal((n) => n + 1), []);

  const setZoom = useCallback((v: number) => setZoomState(clamp(v, 8, 400)), []);

  // Settings/presets/fonts are restored on the client from local storage.
  useEffect(() => {
    const stored = loadSettings();
    setSettings(stored);
    setCustomPresets(loadCustomPresets());
    void refreshFonts();
    const onSettings = () => setSettings(loadSettings());
    const onPresets = () => setCustomPresets(loadCustomPresets());
    const onFonts = () => void refreshFonts();
    window.addEventListener(SETTINGS_CHANGED_EVENT, onSettings);
    window.addEventListener(PRESETS_CHANGED_EVENT, onPresets);
    window.addEventListener(FONTS_CHANGED_EVENT, onFonts);
    return () => {
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettings);
      window.removeEventListener(PRESETS_CHANGED_EVENT, onPresets);
      window.removeEventListener(FONTS_CHANGED_EVENT, onFonts);
    };
  }, [refreshFonts]);

  const addAssetToTimeline = useCallback(
    (assetId: string, opts?: { at?: number; trackId?: string; inPoint?: number; duration?: number }): string | null => {
      const asset = assetsRef.current.find((a) => a.id === assetId);
      if (!asset) return null;
      const at = Math.max(0, opts?.at ?? timeRef.current);
      const duration = opts?.duration ?? (asset.kind === "image" ? 5 : Math.max(0.1, asset.duration - (opts?.inPoint ?? 0)));
      const p = projectRef.current;
      const track = chooseTrack(p, asset.kind, at, duration, opts?.trackId ?? activeTrackRef.current);
      if (!track) {
        notify("Add a matching track first.", "warn");
        return null;
      }
      const clip = clipFromAsset(asset, track.id, at, { inPoint: opts?.inPoint, duration: opts?.duration });
      apply((proj) => ({ ...proj, clips: [...proj.clips, clip] }), { select: [clip.id] });
      setActiveTrackId(track.id);
      return clip.id;
    },
    [apply, notify],
  );

  const addTextClip = useCallback(
    (preset: TextPreset | null, at?: number): string | null => {
      const p = projectRef.current;
      const start = Math.max(0, at ?? timeRef.current);
      const chosen: TextPreset =
        preset ??
        ({
          id: "blank-text",
          name: "Text",
          category: "title",
          description: "Plain editable text layer",
          content: "New text",
          style: { fontSize: 96, fontWeight: 800, shadow: true },
          transform: { x: 0, y: 0 },
        } as TextPreset);
      const duration = preset ? undefined : 3;
      const probe = buildTextClip(chosen, p.tracks[0]?.id ?? "", start, { duration });
      const track = chooseTrack(p, "text", start, probe.duration, activeTrackRef.current);
      if (!track) {
        notify("No text track is available. Add a text track in the Project panel.", "warn");
        return null;
      }
      const clip = buildTextClip(chosen, track.id, start, { duration, name: preset ? undefined : "Text" });
      apply((proj) => ({ ...proj, clips: [...proj.clips, clip] }), { select: [clip.id] });
      setActiveTrackId(track.id);
      return clip.id;
    },
    [apply, notify],
  );

  const addAudioBufferAsClip = useCallback(
    async (buffer: AudioBuffer, name = "Generated Audio.wav", origin: MediaAsset["origin"] = "generated"): Promise<MediaAsset | null> => {
      try {
        const wav = audioBufferToWav(buffer);
        const asset = await createAssetFromBlob(wav, name, "audio", origin);
        setAssets((prev) => [...prev, asset]);
        setBuffers((prev) => ({ ...prev, [asset.id]: buffer }));
        setPeaks((prev) => ({ ...prev, [asset.id]: computePeaks(buffer) }));
        const p = projectRef.current;
        const at = timeRef.current;
        const track = chooseTrack(p, "audio", at, asset.duration, activeTrackRef.current);
        const clip = clipFromAsset(asset, track.id, at, { duration: asset.duration });
        clip.name = name.replace(/\.[^.]+$/, "");
        apply((proj) => ({ ...proj, clips: [...proj.clips, clip] }), { select: [clip.id] });
        setActiveTrackId(track.id);
        notify(`Added ${name} to the timeline.`, "ok");
        return asset;
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not add that audio to the timeline.", "error");
        return null;
      }
    },
    [apply, notify],
  );

  const importFiles = useCallback(
    async (files: File[], opts?: { autoAdd?: boolean; at?: number }): Promise<MediaAsset[]> => {
      if (files.length === 0) return [];
      const imported: MediaAsset[] = [];
      const rejected: string[] = [];
      for (const file of files) {
        try {
          const asset = await createAssetFromFile(file);
          if (asset.kind === "audio" || asset.kind === "video") {
            try {
              const data = await file.arrayBuffer();
              const decoded = await getAudioEngine().decode(data);
              setBuffers((prev) => ({ ...prev, [asset.id]: decoded }));
              const env = computePeaks(decoded);
              setPeaks((prev) => ({ ...prev, [asset.id]: env }));
            } catch {
              // Video without an audio track, or a codec Web Audio cannot decode. Video still works.
            }
          }
          if (asset.kind === "video" || asset.kind === "image") {
            void generateFilmstrip(asset).then((strip) => {
              if (strip.length > 0) setFilmstrips((prev) => ({ ...prev, [asset.id]: strip }));
            });
          }
          imported.push(asset);
        } catch (err) {
          rejected.push(err instanceof Error ? err.message : `Could not import ${file.name}.`);
        }
      }
      if (imported.length > 0) {
        setAssets((prev) => [...prev, ...imported]);
        notify(`Imported ${imported.length} file${imported.length === 1 ? "" : "s"} locally. Nothing was uploaded.`, "ok");
      }
      for (const message of rejected.slice(0, 2)) notify(message, "error");
      if (opts?.autoAdd && imported.length > 0) {
        let cursor = Math.max(0, opts.at ?? timeRef.current);
        for (const asset of imported) {
          const dur = asset.kind === "image" ? 5 : Math.max(0.1, asset.duration);
          const id = addAssetToTimeline(asset.id, { at: cursor });
          if (id) cursor += dur;
        }
      }
      return imported;
    },
    [addAssetToTimeline, notify],
  );

  const importSubtitleFile = useCallback(
    async (file: File): Promise<number> => {
      const raw = await file.text();
      const cues = parseSubtitles(raw);
      if (cues.length === 0) {
        notify("No subtitle cues were found in that file.", "warn");
        return 0;
      }
      const p = projectRef.current;
      const track = p.tracks.find((t) => t.kind === "text") ?? chooseTrack(p, "text", 0, 1);
      if (!track) {
        notify("Add a text track before importing subtitles.", "warn");
        return 0;
      }
      const stageH = p.height;
      const clips = cues.map((cue) => {
        const base = buildTextClip(
          {
            id: "subtitle-import",
            name: "Subtitle",
            category: "caption",
            description: "",
            content: cue.text,
            style: {
              fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
              fontSize: 52,
              fontWeight: 700,
              color: "#ffffff",
              bgColor: "#000000",
              bgOpacity: 0.72,
              padding: 18,
              shadow: false,
              align: "center",
            },
            transform: { x: 0, y: Math.round(stageH * 0.36) },
          },
          track.id,
          cue.start,
          { duration: Math.max(0.3, cue.end - cue.start), name: `Subtitle · ${cue.text.slice(0, 28)}` },
        );
        return base;
      });
      apply((proj) => ({ ...proj, clips: [...proj.clips, ...clips] }));
      notify(`Added ${clips.length} subtitle cue${clips.length === 1 ? "" : "s"} from ${file.name}.`, "ok");
      return clips.length;
    },
    [apply, notify],
  );

  // Drop files handed over from the landing page.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const files = await takeHandoffFiles();
      if (cancelled || files.length === 0) return;
      await importFiles(files, { autoAdd: true, at: 0 });
    })();
    return () => {
      cancelled = true;
    };
  }, [importFiles]);

  const removeAsset = useCallback(
    (assetId: string) => {
      const asset = assetsRef.current.find((a) => a.id === assetId);
      if (asset) {
        try {
          URL.revokeObjectURL(asset.url);
        } catch {
          // ignore
        }
      }
      setAssets((prev) => prev.filter((a) => a.id !== assetId));
      setBuffers((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
      setPeaks((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
      setFilmstrips((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
      apply((proj) => {
        const removed = proj.clips.filter((c) => c.assetId === assetId);
        if (removed.length === 0) return proj;
        return { ...proj, clips: proj.clips.filter((c) => c.assetId !== assetId) };
      });
      notify(`Removed ${asset?.name ?? "asset"} and its timeline clips.`, "info");
    },
    [apply, notify],
  );

  const splitAtPlayhead = useCallback(() => {
    const p = projectRef.current;
    const t = timeRef.current;
    const selected = selectionRef.current.filter((id) => p.clips.some((c) => c.id === id));
    const next = splitProjectAt(p, t, selected.length > 0 ? selected : null, assetDurationMap(assetsRef.current));
    if (next === p) {
      notify("Move the playhead over a clip to split it.", "warn", );
      return;
    }
    const newlySelected = next.clips.filter((c) => Math.abs(c.start + c.duration - t) < 1e-4 || Math.abs(c.start - t) < 1e-4).map((c) => c.id);
    apply(() => next, { select: newlySelected.length > 0 ? newlySelected : selected });
    notify("Split clip at playhead.", "info");
  }, [apply, notify]);

  const deleteSelected = useCallback(
    (ripple = false) => {
      const ids = selectionRef.current;
      if (ids.length === 0) {
        notify("Select a clip first.", "warn");
        return;
      }
      apply((proj) => deleteClips(proj, ids, ripple), { select: [] });
      notify(ripple ? "Ripple deleted selected clips." : "Deleted selected clips.", "info");
    },
    [apply, notify],
  );

  const duplicateSelected = useCallback(() => {
    const ids = selectionRef.current;
    if (ids.length === 0) return;
    const current = projectRef.current;
    const { project: next, newIds } = duplicateClips(current, ids);
    if (newIds.length === 0) return;
    apply(() => next, { select: newIds });
    notify(`Duplicated ${newIds.length} clip${newIds.length === 1 ? "" : "s"}.`, "info");
  }, [apply, notify]);

  const copySelected = useCallback(() => {
    const p = projectRef.current;
    const picks = p.clips.filter((c) => selectionRef.current.includes(c.id));
    clipboardRef.current = clone(picks);
    setClipboardCount(picks.length);
    if (picks.length > 0) notify(`Copied ${picks.length} clip${picks.length === 1 ? "" : "s"}.`, "info");
  }, [notify]);

  const pasteClipboard = useCallback(() => {
    const items = clipboardRef.current;
    if (items.length === 0) {
      notify("Nothing is copied yet.", "warn");
      return;
    }
    const minStart = Math.min(...items.map((c) => c.start));
    const at = timeRef.current;
    const created: import("@/lib/types").Clip[] = [];
    apply((proj) => {
      const next = { ...proj, clips: [...proj.clips] };
      for (const src of items) {
        const targetTrack = proj.tracks.find((t) => t.id === src.trackId) ?? chooseTrack(proj, src.kind, at, src.duration);
        const copy: import("@/lib/types").Clip = {
          ...clone(src),
          id: uid("clip"),
          trackId: targetTrack.id,
          start: Math.max(0, at + (src.start - minStart)),
          linkedId: null,
          keyframes: src.keyframes.map((k) => ({ ...k, id: uid("kf") })),
          effects: src.effects.map((f) => ({ ...f, uid: uid("fx") })),
        };
        created.push(copy);
        next.clips.push(copy);
      }
      return next;
    });
    const ids = created.map((c) => c.id);
    window.setTimeout(() => {
      if (ids.length > 0) select(ids);
    }, 0);
    notify(`Pasted ${ids.length} clip${ids.length === 1 ? "" : "s"}.`, "info");
  }, [apply, notify, select]);

  const toggleLink = useCallback(() => {
    const ids = selectionRef.current;
    if (ids.length < 2) {
      notify("Select two or more clips to link them.", "warn");
      return;
    }
    const p = projectRef.current;
    const picked = p.clips.filter((c) => ids.includes(c.id));
    const currentLinks = new Set(picked.map((c) => c.linkedId).filter(Boolean));
    const unlink = currentLinks.size === 1 && picked.every((c) => c.linkedId);
    const linkId = unlink ? null : uid("link");
    apply((proj) => ({
      ...proj,
      clips: proj.clips.map((c) => (ids.includes(c.id) ? { ...c, linkedId: linkId } : c)),
    }));
    notify(unlink ? "Unlinked clips." : "Linked clips. They now select together.", "ok");
  }, [apply, notify]);

  const addTrack = useCallback(
    (kind: import("@/lib/types").TrackKind) => {
      apply((proj) => addTrackOp(proj, kind));
      notify(`Added a new ${kind} track.`, "info");
    },
    [apply, notify],
  );

  const removeTrack = useCallback(
    (trackId: string) => {
      const p = projectRef.current;
      const track = p.tracks.find((t) => t.id === trackId);
      if (!track) return;
      if (p.tracks.filter((t) => t.kind === track.kind).length <= 1) {
        notify(`Keep at least one ${track.kind} track.`, "warn");
        return;
      }
      apply((proj) => removeTrackOp(proj, trackId), { select: [] });
      notify(`Removed track ${track.name}.`, "info");
    },
    [apply, notify],
  );

  const setPlaying = useCallback((next: boolean) => {
    playingRef.current = next;
    setPlayingState(next);
  }, []);

  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      playingRef.current = false;
      setPlayingState(false);
      return;
    }
    const p = projectRef.current;
    const end = p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
    if (end <= 0.05) {
      notify("Add a clip to the timeline to start playback.", "warn");
      return;
    }
    if (timeRef.current >= end - 0.03) {
      timeRef.current = 0;
      setTimeState(0);
    }
    playingRef.current = true;
    setPlayingState(true);
  }, [notify]);

  const busyRef = useRef(false);

  const loadDemo = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy({ label: "Preparing the demo project…", ratio: 0 });
    setPlaying(false);
    try {
      const result = await createDemoProject((label, ratio) => setBusy({ label, ratio }));
      setBusy({ label: "Building filmstrips…", ratio: 0.98 });
      const videoAsset = result.assets.find((a) => a.kind === "video");
      let strips: string[] = [];
      if (videoAsset) strips = await generateFilmstrip(videoAsset, 8);
      setAssets(result.assets);
      setBuffers(result.buffers);
      setPeaks(result.peaks);
      setFilmstrips(videoAsset && strips.length > 0 ? { [videoAsset.id]: strips } : {});
      setSelection([]);
      timeRef.current = 0;
      setTimeState(0);
      setDoc((d) => ({ project: result.project, past: [...d.past.slice(-10), d.project], future: [] }));
      setBusy(null);
      notify("Demo project loaded. Press Space to play.", "ok");
    } catch (err) {
      setBusy(null);
      notify(err instanceof Error ? err.message : "Could not load the demo project.", "error");
    } finally {
      busyRef.current = false;
    }
  }, [notify, setPlaying]);

  const selectedClips = useMemo(() => {
    const set = new Set(selection);
    return doc.project.clips.filter((c) => set.has(c.id));
  }, [doc.project.clips, selection]);

  const selectedClip = useMemo(() => {
    if (selection.length === 0) return null;
    for (let i = selection.length - 1; i >= 0; i--) {
      const found = doc.project.clips.find((c) => c.id === selection[i]);
      if (found) return found;
    }
    return null;
  }, [doc.project.clips, selection]);

  const editorValue = useMemo<EditorContextValue>(
    () => ({
      project: doc.project,
      assets,
      buffers,
      peaks,
      filmstrips,
      selection,
      selectedClip,
      selectedClips,
      activeTrackId,
      setActiveTrackId,
      select,
      settings,
      updateSettings,
      fonts,
      customPresets,
      refreshFonts,
      refreshPresets,
      addCustomPreset,
      removeCustomPreset,
      importPresetJson,
      snap,
      setSnap,
      tool,
      setTool,
      zoom,
      setZoom,
      fitSignal,
      requestFit,
      canUndo: doc.past.length > 0,
      canRedo: doc.future.length > 0,
      undo,
      redo,
      apply,
      live,
      beginGesture,
      notify,
      toasts,
      dismissToast,
      busy,
      loadDemo,
      importFiles,
      importSubtitleFile,
      addAssetToTimeline,
      addTextClip,
      addAudioBufferAsClip,
      removeAsset,
      splitAtPlayhead,
      deleteSelected,
      duplicateSelected,
      copySelected,
      pasteClipboard,
      clipboardCount,
      toggleLink,
      addTrack,
      removeTrack,
      togglePlay,
      setPlaying,
      seek,
      getTime,
      getDuration,
    }),
    [
      doc.project, doc.past.length, doc.future.length, assets, buffers, peaks, filmstrips, selection, selectedClip, selectedClips,
      activeTrackId, settings, updateSettings, fonts, customPresets, refreshFonts, refreshPresets, addCustomPreset,
      removeCustomPreset, importPresetJson, snap, tool, zoom, fitSignal, requestFit, undo, redo, apply, live, beginGesture,
      notify, toasts, dismissToast, busy, loadDemo, importFiles, importSubtitleFile, addAssetToTimeline, addTextClip,
      addAudioBufferAsClip, removeAsset, splitAtPlayhead, deleteSelected, duplicateSelected, copySelected, pasteClipboard, clipboardCount,
      toggleLink, addTrack, removeTrack, togglePlay, setPlaying, seek, getTime, getDuration, select,
    ],
  );

  const playbackValue = useMemo<PlaybackValue>(() => ({ time, playing }), [time, playing]);

  return (
    <EditorContext.Provider value={editorValue}>
      <PlaybackContext.Provider value={playbackValue}>{children}</PlaybackContext.Provider>
    </EditorContext.Provider>
  );
}

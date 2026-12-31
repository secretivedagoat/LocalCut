"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSfxBuffer } from "@/lib/demo";
import { kindBadge } from "@/lib/media";
import {
  AUDIO_CATEGORIES,
  AUDIO_PRESETS,
  EFFECT_CATEGORIES,
  EFFECT_PRESETS,
  MOTION_CATEGORIES,
  MOTION_PRESETS,
  SFX_NAMES,
  TEXT_CATEGORIES,
  TEXT_PRESETS,
  TRANSITION_CATEGORIES,
  TRANSITION_PRESETS,
} from "@/lib/presets";
import {
  allFonts,
  deleteCustomFont,
  exportPresetFile,
  makeCustomPreset,
  storeCustomFontFile,
  type AnyPreset,
  type PresetKind,
} from "@/lib/storage";
import type { AudioPreset, EffectPreset, MotionPreset, TextPreset, TransitionPreset } from "@/lib/types";
import { downloadJson, fmtShort } from "@/lib/utils";
import { useEditor } from "./EditorContext";
import { applyAudioPreset, applyEffect, applyMotionPreset, applyTransition } from "./ops";

type TabId = "media" | "audio" | "text" | "effects" | "transitions" | "motion";

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: "media", label: "Media", icon: "▤" },
  { id: "audio", label: "Audio", icon: "♪" },
  { id: "text", label: "Text", icon: "Aa" },
  { id: "effects", label: "Effects", icon: "✦" },
  { id: "transitions", label: "Transitions", icon: "⇄" },
  { id: "motion", label: "Motion", icon: "〰" },
];

function FilterBar({
  categories,
  value,
  onChange,
  query,
  onQuery,
  placeholder,
}: {
  categories: { id: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  query: string;
  onQuery: (q: string) => void;
  placeholder: string;
}) {
  return (
    <div className="ab-filter">
      <input
        className="ab-search"
        type="search"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <div className="ab-chips" role="tablist" aria-label="Categories">
        <button className={`ab-chip ${value === "all" ? "active" : ""}`} onClick={() => onChange("all")}>
          All
        </button>
        {categories.map((c) => (
          <button key={c.id} className={`ab-chip ${value === c.id ? "active" : ""}`} onClick={() => onChange(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SaveRow({
  placeholder,
  buttonLabel,
  disabled,
  onSave,
}: {
  placeholder: string;
  buttonLabel: string;
  disabled?: boolean;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave(trimmed);
    setName("");
  };
  return (
    <div className="ab-save-row">
      <input
        className="ab-input"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
        }}
      />
      <button className="ab-btn" disabled={disabled || !name.trim()} onClick={save}>
        {buttonLabel}
      </button>
    </div>
  );
}

function PresetTools({ kind, label }: { kind: PresetKind; label: string }) {
  const ed = useEditor();
  const fileRef = useRef<HTMLInputElement>(null);
  const custom = ed.customPresets[kind] as AnyPreset[];
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const result = await ed.importPresetJson(file, kind);
    ed.notify(result.message, result.ok ? "ok" : "error");
  };
  const exportMine = () => {
    if (custom.length === 0) return;
    const pack = exportPresetFile(kind, custom, `My ${label} Presets`);
    downloadJson(pack, `vespercut-${kind}-presets.json`);
    ed.notify(`Exported ${custom.length} custom ${kind} preset${custom.length === 1 ? "" : "s"} as JSON.`, "ok");
  };
  return (
    <div className="ab-preset-tools">
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button className="ab-btn ghost" onClick={() => fileRef.current?.click()} title={`Import a ${kind} preset or preset pack (.json)`}>
        Import preset JSON
      </button>
      <button className="ab-btn ghost" onClick={exportMine} disabled={custom.length === 0} title="Download your custom presets as a JSON pack">
        Export my presets{custom.length > 0 ? ` (${custom.length})` : ""}
      </button>
    </div>
  );
}

function presetIcon(kind: string): string {
  if (kind === "dissolve") return "◐";
  if (kind === "slide") return "⇥";
  if (kind === "wipe") return "◧";
  if (kind === "optical") return "◎";
  return "⇄";
}

// ---------------------------------------------------------------------------
// Media tab
// ---------------------------------------------------------------------------

function MediaTab() {
  const ed = useEditor();
  const mediaRef = useRef<HTMLInputElement>(null);
  const subRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleFiles = useCallback(
    async (list: FileList | File[] | null) => {
      const files = list ? Array.from(list) : [];
      if (files.length === 0) return;
      setBusy(true);
      try {
        await ed.importFiles(files);
      } finally {
        setBusy(false);
      }
    },
    [ed],
  );

  const handleSubtitle = async (file: File | undefined) => {
    if (!file) return;
    await ed.importSubtitleFile(file);
  };

  return (
    <div className="ab-tab-body">
      <div className="ab-media-actions">
        <input
          ref={mediaRef}
          type="file"
          multiple
          accept="video/*,audio/*,image/*,.mp4,.webm,.mov,.mkv,.m4v,.mp3,.wav,.ogg,.flac,.m4a,.aac,.png,.jpg,.jpeg,.webp,.gif"
          hidden
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <button className="ab-primary-btn" onClick={() => mediaRef.current?.click()} disabled={busy}>
          {busy ? "Importing…" : "＋ Import media"}
        </button>
        <input
          ref={subRef}
          type="file"
          accept=".srt,.vtt,text/vtt,application/x-subrip"
          hidden
          onChange={(e) => {
            void handleSubtitle(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button className="ab-btn" onClick={() => subRef.current?.click()} title="Import an SRT or WebVTT file as caption clips">
          Subtitles (.srt / .vtt)
        </button>
      </div>
      <div
        className={`ab-drop ${dragOver ? "over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
      >
        {dragOver ? "Drop to import locally" : "Drag video, audio, image or subtitle files here"}
      </div>
      <p className="ab-note">Files are decoded on this device. Nothing is uploaded.</p>
      {ed.assets.length === 0 ? (
        <div className="ab-empty">
          <strong>No media yet</strong>
          <span>Import files above, or use Air Control (Ctrl/⌘ K) to load the demo project.</span>
        </div>
      ) : (
        <div className="ab-asset-list">
          {ed.assets.map((asset) => {
            const strip = ed.filmstrips[asset.id];
            const onTimeline = ed.project.clips.some((c) => c.assetId === asset.id);
            return (
              <div key={asset.id} className="ab-asset">
                <div className={`ab-asset-thumb kind-${asset.kind}`}>
                  {strip && strip.length > 0 ? (
                    <img src={strip[0]} alt="" />
                  ) : (
                    <span aria-hidden>{asset.kind === "audio" ? "♪" : asset.kind === "image" ? "▣" : "▶"}</span>
                  )}
                  {onTimeline && <i className="ab-on-tl" title="Used on the timeline" />}
                </div>
                <div className="ab-asset-info">
                  <strong title={asset.name}>{asset.name}</strong>
                  <span>{kindBadge(asset)} · {fmtShort(asset.duration)}</span>
                </div>
                <div className="ab-asset-btns">
                  {asset.kind === "audio" && ed.buffers[asset.id] && (
                    <button
                      className="ab-icon-btn"
                      title="Audition through the master output"
                      onClick={() => void import("@/lib/audio").then((m) => m.getAudioEngine().previewBuffer(ed.buffers[asset.id]))}
                    >
                      ▶
                    </button>
                  )}
                  <button
                    className="ab-btn small"
                    title="Add to the timeline at the playhead"
                    onClick={() => {
                      const id = ed.addAssetToTimeline(asset.id);
                      if (id) ed.notify(`Added ${asset.name} at the playhead.`, "ok");
                    }}
                  >
                    + Timeline
                  </button>
                  <button className="ab-icon-btn danger" title="Remove asset and its clips" onClick={() => ed.removeAsset(asset.id)}>
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Audio tab
// ---------------------------------------------------------------------------

function AudioTab() {
  const ed = useEditor();
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [generating, setGenerating] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recRef = useRef<{ recorder: MediaRecorder; stream: MediaStream; timer: number } | null>(null);
  const busySfx = useRef(false);

  const presets = useMemo(() => {
    const custom = ed.customPresets.audio as AudioPreset[];
    const all = [...custom, ...AUDIO_PRESETS];
    const q = query.trim().toLowerCase();
    return all.filter((p) => (cat === "all" || p.category === cat) && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q)));
  }, [cat, query, ed.customPresets.audio]);

  const makeSfx = async (kind: string) => {
    if (busySfx.current) return;
    busySfx.current = true;
    setGenerating(kind);
    try {
      const buffer = await createSfxBuffer(kind);
      await ed.addAudioBufferAsClip(buffer, `${kind}.wav`, "generated");
    } catch (err) {
      ed.notify(err instanceof Error ? err.message : "Could not synthesize that sound effect.", "error");
    } finally {
      setGenerating(null);
      busySfx.current = false;
    }
  };

  const startRecording = async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      ed.notify("Microphone recording is not supported in this browser.", "error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      let timer = 0;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        window.clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        recRef.current = null;
        setRecording(false);
        setElapsed(0);
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          const data = await blob.arrayBuffer();
          const buffer = await import("@/lib/audio").then((m) => m.getAudioEngine().decode(data));
          const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, "-");
          await ed.addAudioBufferAsClip(buffer, `Mic Recording ${stamp}.wav`, "recording");
        } catch {
          ed.notify("The recording could not be decoded. Try a longer take.", "error");
        }
      };
      recorder.start();
      const started = performance.now();
      timer = window.setInterval(() => setElapsed((performance.now() - started) / 1000), 100);
      recRef.current = { recorder, stream, timer };
      setRecording(true);
    } catch {
      ed.notify("Microphone permission was denied. Allow access in your browser to record.", "error");
    }
  };

  const stopRecording = () => {
    const rec = recRef.current;
    if (rec && rec.recorder.state !== "inactive") rec.recorder.stop();
  };

  useEffect(() => {
    return () => {
      const rec = recRef.current;
      if (rec) {
        window.clearInterval(rec.timer);
        try {
          if (rec.recorder.state !== "inactive") rec.recorder.stop();
        } catch {
          // ignore
        }
        rec.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const applyPreset = (preset: AudioPreset) => {
    const ids = ed.selectedClips.filter((c) => c.kind === "audio" || c.kind === "video").map((c) => c.id);
    if (ids.length === 0) {
      ed.notify("Select an audio or video clip on the timeline first.", "warn");
      return;
    }
    ed.apply((p) => ({ ...p, clips: p.clips.map((c) => (ids.includes(c.id) ? applyAudioPreset(c, preset) : c)) }));
    ed.notify(`Applied audio chain “${preset.name}”${ids.length > 1 ? ` to ${ids.length} clips` : ""}.`, "ok");
  };

  const saveCurrent = (name: string) => {
    const primary = ed.selectedClips.find((c) => c.kind === "audio" || c.kind === "video");
    if (!primary) return;
    const a = primary.audio;
    const item = makeCustomPreset("audio", name, {
      category: "creative",
      description: "Custom audio chain saved from the timeline",
      gainDb: a.gainDb,
      pan: a.pan,
      eq: { ...a.eq },
      compressor: { ...a.compressor },
      gateDb: a.gateDb,
      reverb: a.reverb,
    });
    ed.addCustomPreset("audio", item);
    ed.notify(`Saved audio preset “${name}”.`, "ok");
  };

  return (
    <div className="ab-tab-body">
      <section className="ab-section">
        <h4>Sound effects · synthesized locally</h4>
        <div className="ab-sfx-grid">
          {SFX_NAMES.map((name) => (
            <button key={name} className="ab-sfx" onClick={() => void makeSfx(name)} disabled={generating !== null} title={`Synthesize ${name} and add it to the audio track at the playhead`}>
              {generating === name ? "…" : "♪"} {name}
            </button>
          ))}
        </div>
      </section>
      <section className="ab-section">
        <h4>Microphone</h4>
        <div className="ab-rec-row">
          {!recording ? (
            <button className="ab-btn record" onClick={() => void startRecording()}>● Record voiceover</button>
          ) : (
            <button className="ab-btn record active" onClick={stopRecording}>■ Stop · {elapsed.toFixed(1)}s</button>
          )}
          <span className="ab-note">Records on this device and adds the take at the playhead.</span>
        </div>
      </section>
      <section className="ab-section">
        <h4>Audio chains <span className="ab-count">{ed.selectedClips.filter((c) => c.kind !== "text").length} selected</span></h4>
        <FilterBar categories={AUDIO_CATEGORIES} value={cat} onChange={setCat} query={query} onQuery={setQuery} placeholder="Search audio presets…" />
        <div className="ab-preset-list">
          {presets.map((p) => (
            <button key={p.id} className="ab-row-preset" onClick={() => applyPreset(p)} title={`Apply “${p.name}” to the selected audio clip`}>
              <span className="ab-row-main">
                <strong>{p.name}</strong>
                <em>{p.description}</em>
              </span>
              <span className="ab-row-meta">
                {p.gainDb > 0 ? "+" : ""}{p.gainDb} dB{p.reverb > 0 ? ` · rev ${p.reverb}%` : ""}{p.gateDb > -90 ? " · gate" : ""}
                {p.custom && <i className="ab-custom-tag">custom</i>}
              </span>
            </button>
          ))}
          {presets.length === 0 && <div className="ab-empty small">No presets match that search.</div>}
        </div>
        <SaveRow placeholder="Name this audio chain…" buttonLabel="Save chain" disabled={!ed.selectedClips.some((c) => c.kind === "audio" || c.kind === "video")} onSave={saveCurrent} />
        <PresetTools kind="audio" label="audio" />
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Text tab
// ---------------------------------------------------------------------------

function TextTab() {
  const ed = useEditor();
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const fontRef = useRef<HTMLInputElement>(null);
  const [fontBusy, setFontBusy] = useState(false);

  const presets = useMemo(() => {
    const custom = ed.customPresets.text as TextPreset[];
    const all = [...custom, ...TEXT_PRESETS];
    const q = query.trim().toLowerCase();
    return all.filter((p) => (cat === "all" || p.category === cat) && (!q || `${p.name} ${p.description} ${p.content}`.toLowerCase().includes(q)));
  }, [cat, query, ed.customPresets.text]);

  const customFonts = ed.fonts;
  const totalFonts = allFonts(ed.fonts).length;

  const installFont = async (file: File | undefined) => {
    if (!file) return;
    setFontBusy(true);
    try {
      const entry = await storeCustomFontFile(file, "sans");
      if (!entry) {
        ed.notify("Unsupported font file. Use .ttf, .otf, .woff or .woff2.", "error");
      } else {
        await ed.refreshFonts();
        ed.notify(`Installed font “${entry.name}”. It is saved in this browser's IndexedDB.`, "ok");
      }
    } catch {
      ed.notify("Could not install that font file.", "error");
    } finally {
      setFontBusy(false);
    }
  };

  const removeFont = async (id: string, name: string) => {
    await deleteCustomFont(id);
    await ed.refreshFonts();
    ed.notify(`Removed font “${name}”.`, "info");
  };

  const saveStyle = (name: string) => {
    const clip = ed.selectedClip;
    if (!clip || clip.kind !== "text" || !clip.text) return;
    const template = clip.text.template;
    const category: TextPreset["category"] = template === "lower" || template === "caption" || template === "overlay" ? template : "title";
    const item = makeCustomPreset("text", name, {
      category,
      description: "Custom text style saved from the timeline",
      content: clip.text.content,
      style: { ...clip.text },
      transform: { x: clip.transform.x, y: clip.transform.y, rotation: clip.transform.rotation, scale: clip.transform.scale },
    });
    ed.addCustomPreset("text", item);
    ed.notify(`Saved text preset “${name}”.`, "ok");
  };

  return (
    <div className="ab-tab-body">
      <div className="ab-media-actions">
        <button className="ab-primary-btn" onClick={() => ed.addTextClip(null)}>＋ New text layer</button>
      </div>
      <FilterBar categories={TEXT_CATEGORIES} value={cat} onChange={setCat} query={query} onQuery={setQuery} placeholder="Search text presets…" />
      <div className="ab-text-grid">
        {presets.map((p) => {
          const st = p.style;
          return (
            <button
              key={p.id}
              className="ab-text-card"
              onClick={() => {
                const id = ed.addTextClip(p);
                if (id) ed.notify(`Added “${p.name}” to the text track.`, "ok");
              }}
              title={`Add “${p.name}” at the playhead`}
            >
              <span
                className="ab-aa"
                style={{
                  fontFamily: st.fontFamily,
                  color: st.color ?? "#ffffff",
                  background: st.bgOpacity && st.bgOpacity > 0.05 ? st.bgColor ?? "#111827" : undefined,
                  fontWeight: st.fontWeight ?? 700,
                  fontStyle: st.italic ? "italic" : "normal",
                  textTransform: st.uppercase ? "uppercase" : "none",
                }}
              >
                Aa
              </span>
              <span className="ab-text-info">
                <strong>{p.name}{p.custom ? " · custom" : ""}</strong>
                <em>{p.description}</em>
                {p.custom && (
                  <span
                    className="ab-del-link"
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      ed.removeCustomPreset("text", p.id);
                      ed.notify(`Deleted custom preset “${p.name}”.`, "info");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.stopPropagation();
                        ed.removeCustomPreset("text", p.id);
                      }
                    }}
                  >
                    Delete
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {presets.length === 0 && <div className="ab-empty small">No text presets match that search.</div>}
      <SaveRow placeholder="Name this text style…" buttonLabel="Save style" disabled={!ed.selectedClip || ed.selectedClip.kind !== "text"} onSave={saveStyle} />
      <PresetTools kind="text" label="text" />

      <section className="ab-section">
        <h4>Fonts <span className="ab-count">{totalFonts} available</span></h4>
        <input
          ref={fontRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
          hidden
          onChange={(e) => {
            void installFont(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="ab-media-actions">
          <button className="ab-btn" onClick={() => fontRef.current?.click()} disabled={fontBusy}>
            {fontBusy ? "Installing…" : "＋ Install font file"}
          </button>
          <span className="ab-note">.ttf · .otf · .woff · .woff2</span>
        </div>
        {customFonts.length === 0 ? (
          <p className="ab-note">Your custom fonts are stored in IndexedDB and loaded with the FontFace API. They work in preview and export.</p>
        ) : (
          <div className="ab-font-list">
            {customFonts.map((f) => (
              <div key={f.id} className="ab-font-row">
                <span style={{ fontFamily: f.stack }}>{f.name}</span>
                <button className="ab-icon-btn danger" title="Remove custom font" onClick={() => void removeFont(f.id, f.name)}>
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Effects tab
// ---------------------------------------------------------------------------

function EffectsTab() {
  const ed = useEditor();
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const visual = ed.selectedClips.filter((c) => c.kind !== "audio");

  const presets = useMemo(() => {
    const custom = ed.customPresets.effect as EffectPreset[];
    const all = [...custom, ...EFFECT_PRESETS];
    const q = query.trim().toLowerCase();
    return all.filter((p) => (cat === "all" || p.category === cat) && (!q || `${p.name} ${p.description} ${p.shader}`.toLowerCase().includes(q)));
  }, [cat, query, ed.customPresets.effect]);

  const applyFx = (preset: EffectPreset) => {
    const ids = visual.map((c) => c.id);
    if (ids.length === 0) {
      ed.notify("Select a video, image or text clip on the timeline first.", "warn");
      return;
    }
    const clip = visual[0];
    if (clip.effects.length >= 4) {
      ed.notify(`A clip can stack up to 4 effects. “${clip.effects[3].name}” was replaced.`, "warn");
    }
    ed.apply((p) => ({ ...p, clips: p.clips.map((c) => (ids.includes(c.id) ? applyEffect(c, preset) : c)) }));
    ed.notify(`Applied ${preset.name}${ids.length > 1 ? ` to ${ids.length} clips` : ""}.`, "ok");
  };

  const saveCurrent = (name: string) => {
    const primary = visual.find((c) => c.effects.length > 0);
    if (!primary) return;
    const fx = primary.effects[primary.effects.length - 1];
    const base = EFFECT_PRESETS.find((p) => p.shader === fx.shader);
    const item = makeCustomPreset("effect", name, {
      category: base?.category ?? "film",
      description: "Custom effect preset saved from the timeline",
      shader: fx.shader,
      amount: fx.amount,
      params: { ...(base?.params ?? {}) },
    });
    ed.addCustomPreset("effect", item);
    ed.notify(`Saved effect preset “${name}”.`, "ok");
  };

  return (
    <div className="ab-tab-body">
      <FilterBar categories={EFFECT_CATEGORIES} value={cat} onChange={setCat} query={query} onQuery={setQuery} placeholder="Search effects…" />
      <p className="ab-note">{visual.length > 0 ? `Click an effect to apply it to ${visual.length === 1 ? visual[0].name : `${visual.length} selected clips`}.` : "Select a clip, then click an effect to apply it."}</p>
      <div className="ab-fx-grid">
        {presets.map((p) => (
          <button key={p.id} className="ab-fx-card" onClick={() => applyFx(p)} title={`${p.description} — shader: ${p.shader}`}>
            <span className="ab-fx-orb" aria-hidden>✦</span>
            <span className="ab-fx-info">
              <strong>{p.name}{p.custom ? " · custom" : ""}</strong>
              <em>{p.description}</em>
            </span>
            <span className="ab-fx-tag">{p.category}{p.custom ? " · mine" : ""}</span>
            {p.custom && (
              <span
                className="ab-del-link"
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  ed.removeCustomPreset("effect", p.id);
                  ed.notify(`Deleted custom preset “${p.name}”.`, "info");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") ed.removeCustomPreset("effect", p.id);
                }}
              >
                Delete
              </span>
            )}
          </button>
        ))}
      </div>
      {presets.length === 0 && <div className="ab-empty small">No effects match that search.</div>}
      <SaveRow placeholder="Name this effect look…" buttonLabel="Save effect" disabled={!visual.some((c) => c.effects.length > 0)} onSave={saveCurrent} />
      <PresetTools kind="effect" label="effect" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Transitions tab
// ---------------------------------------------------------------------------

function TransitionsTab() {
  const ed = useEditor();
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const visual = ed.selectedClips.filter((c) => c.kind !== "audio");

  const presets = useMemo(() => {
    const custom = ed.customPresets.transition as TransitionPreset[];
    const all = [...custom, ...TRANSITION_PRESETS];
    const q = query.trim().toLowerCase();
    return all.filter((p) => (cat === "all" || p.category === cat) && (!q || `${p.name} ${p.description} ${p.kind}`.toLowerCase().includes(q)));
  }, [cat, query, ed.customPresets.transition]);

  const applyTr = (preset: TransitionPreset) => {
    const ids = visual.map((c) => c.id);
    if (ids.length === 0) {
      ed.notify("Select the clip that should transition out first.", "warn");
      return;
    }
    ed.apply((p) => ({ ...p, clips: p.clips.map((c) => (ids.includes(c.id) ? applyTransition(c, preset) : c)) }));
    ed.notify(`Set “${preset.name}” as the outgoing transition. It blends into the next clip on the same track.`, "ok");
  };

  const saveCurrent = (name: string) => {
    const primary = visual.find((c) => c.transitionOut);
    if (!primary?.transitionOut) return;
    const tr = primary.transitionOut;
    const base = TRANSITION_PRESETS.find((p) => p.kind === tr.kind);
    const item = makeCustomPreset("transition", name, {
      category: base?.category ?? "dissolve",
      description: "Custom transition saved from the timeline",
      kind: tr.kind,
      duration: tr.duration,
    });
    ed.addCustomPreset("transition", item);
    ed.notify(`Saved transition preset “${name}”.`, "ok");
  };

  return (
    <div className="ab-tab-body">
      <FilterBar categories={TRANSITION_CATEGORIES} value={cat} onChange={setCat} query={query} onQuery={setQuery} placeholder="Search transitions…" />
      <p className="ab-note">
        {visual.length > 0
          ? `Click a transition to set it on the end of ${visual.length === 1 ? visual[0].name : `${visual.length} selected clips`}.`
          : "Select a visual clip. The transition overlaps its last moments and the next clip on the same track."}
      </p>
      <div className="ab-tr-grid">
        {presets.map((p) => (
          <button key={p.id} className="ab-tr-card" onClick={() => applyTr(p)} title={`${p.description} · ${p.duration.toFixed(2)}s`}>
            <span className={`ab-tr-icon cat-${p.category}`} aria-hidden>{presetIcon(p.category)}</span>
            <strong>{p.name}{p.custom ? " · custom" : ""}</strong>
            <em>{p.description}</em>
            <span className="ab-tr-dur">{p.duration.toFixed(2)}s · {p.custom ? "custom" : p.category}</span>
            {p.custom && (
              <span
                className="ab-del-link"
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  ed.removeCustomPreset("transition", p.id);
                  ed.notify(`Deleted custom preset “${p.name}”.`, "info");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") ed.removeCustomPreset("transition", p.id);
                }}
              >
                Delete
              </span>
            )}
          </button>
        ))}
      </div>
      {presets.length === 0 && <div className="ab-empty small">No transitions match that search.</div>}
      <SaveRow placeholder="Name this transition…" buttonLabel="Save transition" disabled={!visual.some((c) => c.transitionOut)} onSave={saveCurrent} />
      <PresetTools kind="transition" label="transition" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Motion tab
// ---------------------------------------------------------------------------

function MotionTab() {
  const ed = useEditor();
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const visual = ed.selectedClips.filter((c) => c.kind !== "audio");

  const presets = useMemo(() => {
    const custom = ed.customPresets.motion as MotionPreset[];
    const all = [...custom, ...MOTION_PRESETS];
    const q = query.trim().toLowerCase();
    return all.filter((p) => (cat === "all" || p.category === cat) && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q)));
  }, [cat, query, ed.customPresets.motion]);

  const applyMotion = (preset: MotionPreset) => {
    const ids = visual.map((c) => c.id);
    if (ids.length === 0) {
      ed.notify("Select a video, image or text clip on the timeline first.", "warn");
      return;
    }
    ed.apply((p) => ({ ...p, clips: p.clips.map((c) => (ids.includes(c.id) ? applyMotionPreset(c, preset) : c)) }));
    ed.notify(`Applied “${preset.name}”${ids.length > 1 ? ` to ${ids.length} clips` : ""}.`, "ok");
  };

  const clearMotion = () => {
    const ids = visual.map((c) => c.id);
    if (ids.length === 0) {
      ed.notify("Select a clip first.", "warn");
      return;
    }
    const props = ["x", "y", "rotation", "scale", "flash"];
    ed.apply((p) => ({
      ...p,
      clips: p.clips.map((c) =>
        ids.includes(c.id)
          ? { ...c, speedRamp: undefined, keyframes: c.keyframes.filter((k) => !props.includes(k.property)) }
          : c,
      ),
    }));
    ed.notify("Cleared motion keyframes from the selected clips.", "ok");
  };

  return (
    <div className="ab-tab-body">
      <FilterBar categories={MOTION_CATEGORIES} value={cat} onChange={setCat} query={query} onQuery={setQuery} placeholder="Search shakes, flashes, ramps…" />
      <p className="ab-note">
        {visual.length > 0
          ? `Click a motion preset to apply it to ${visual.length === 1 ? visual[0].name : `${visual.length} selected clips`}. Presets write real keyframes you can edit in the Inspector.`
          : "Select a clip, then click a shake, flash, speed ramp or Ken Burns move."}
      </p>
      <div className="ab-motion-list">
        {presets.map((p) => (
          <button key={p.id} className="ab-row-preset" onClick={() => applyMotion(p)} title={`${p.description} — ${p.kind}`}>
            <span className={`ab-motion-icon kind-${p.kind}`} aria-hidden>
              {p.kind === "shake" ? "〰" : p.kind === "flash" ? "⚡" : p.kind === "speedRamp" ? "⏩" : "🎞"}
            </span>
            <span className="ab-row-main">
              <strong>{p.name}{p.custom ? " · custom" : ""}</strong>
              <em>{p.description}</em>
            </span>
            <span className="ab-row-meta">{p.kind === "speedRamp" ? "speed ramp" : p.kind === "kenBurns" ? "Ken Burns" : p.kind}{p.custom ? " · custom" : ""}</span>
            {p.custom && (
              <span
                className="ab-del-link"
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  ed.removeCustomPreset("motion", p.id);
                  ed.notify(`Deleted custom preset “${p.name}”.`, "info");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") ed.removeCustomPreset("motion", p.id);
                }}
              >
                Delete
              </span>
            )}
          </button>
        ))}
      </div>
      {presets.length === 0 && <div className="ab-empty small">No motion presets match that search.</div>}
      <div className="ab-media-actions">
        <button className="ab-btn ghost" onClick={clearMotion} disabled={visual.length === 0}>Clear motion keyframes</button>
      </div>
      <PresetTools kind="motion" label="motion" />
    </div>
  );
}

// ---------------------------------------------------------------------------

export function AssetBrowser() {
  const [tab, setTab] = useState<TabId>("media");
  return (
    <aside className="ab-panel" aria-label="Asset library">
      <div className="ab-tabs" role="tablist" aria-label="Library tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`ab-tab ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
            title={t.label}
          >
            <span aria-hidden>{t.icon}</span>
            <em>{t.label}</em>
          </button>
        ))}
      </div>
      <div className="ab-body">
        {tab === "media" && <MediaTab />}
        {tab === "audio" && <AudioTab />}
        {tab === "text" && <TextTab />}
        {tab === "effects" && <EffectsTab />}
        {tab === "transitions" && <TransitionsTab />}
        {tab === "motion" && <MotionTab />}
      </div>
    </aside>
  );
}

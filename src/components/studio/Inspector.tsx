"use client";

import React, { useCallback, useMemo, useState } from "react";
import { detectSilence } from "@/lib/audio";
import { sourceTimeAt, toggleKeyframe } from "@/lib/keyframes";
import {
  EFFECT_CATEGORIES,
  EFFECT_PRESETS,
} from "@/lib/presets";
import { allFonts } from "@/lib/storage";
import {
  ASPECT_SIZES,
  aspectFromSize,
  clamp,
  defaultAudio,
  type AspectId,
  type BlendMode,
  type Clip,
  type EffectPreset,
  type Easing,
  type Marker,
  type Project,
  type TextProps,
  type TrackKind,
  uid,
} from "@/lib/types";
import { fmtTime } from "@/lib/utils";
import { useEditor, usePlayback } from "./EditorContext";
import { applyEffect, cutSilencesFromClip, timelineLength } from "./ops";

const KF_PROPS = ["x", "y", "scale", "rotation", "opacity", "exposure", "saturation", "blur"] as const;

function propValue(clip: Clip, prop: string): number {
  switch (prop) {
    case "x":
      return clip.transform.x;
    case "y":
      return clip.transform.y;
    case "scale":
      return clip.transform.scale;
    case "rotation":
      return clip.transform.rotation;
    case "opacity":
      return clip.opacity;
    case "exposure":
      return clip.grade.exposure;
    case "saturation":
      return clip.grade.saturation;
    case "blur":
      return clip.grade.blur;
    case "flash":
      return clip.keyframes.find((k) => k.property === "flash")?.value ?? 0;
    case "volume":
      return clip.audio.gainDb;
    default:
      return 0;
  }
}

function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onStart,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onStart?: () => void;
  onChange: (v: number) => void;
}) {
  const decimals = step < 0.05 ? 3 : step < 1 ? 2 : 0;
  const shown = Number.isFinite(value) ? Number(value.toFixed(decimals)) : 0;
  return (
    <label className="insp-range">
      <span className="insp-range-head">
        <span className="insp-range-label">{label}</span>
        <span className="insp-range-input">
          <input
            className="insp-num"
            type="number"
            value={shown}
            min={min}
            max={max}
            step={step}
            onFocus={onStart}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) onChange(clamp(v, min, max));
            }}
            aria-label={label}
          />
          {suffix && <em>{suffix}</em>}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamp(Number.isFinite(value) ? value : 0, min, max)}
        onPointerDown={onStart}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label} slider`}
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <label className="insp-select">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="insp-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

type ClipTab = "transform" | "effects" | "speed" | "audio" | "text";

function ClipInspector({ clip }: { clip: Clip }) {
  const ed = useEditor();
  const { time } = usePlayback();
  const [tab, setTab] = useState<ClipTab>(clip.kind === "text" ? "text" : clip.kind === "audio" ? "audio" : "transform");
  const [fxChoice, setFxChoice] = useState(EFFECT_PRESETS[0]?.id ?? "");
  const localTime = clamp(time - clip.start, 0, clip.duration);
  const asset = clip.assetId ? ed.assets.find((a) => a.id === clip.assetId) : undefined;
  const assetDur = asset?.duration ?? clip.inPoint + clip.duration;

  const live = useCallback((fn: (c: Clip) => Clip) => {
    ed.live((p) => ({ ...p, clips: p.clips.map((c) => (c.id === clip.id ? fn(c) : c)) }));
  }, [ed, clip.id]);

  const commit = useCallback((fn: (c: Clip) => Clip) => {
    ed.apply((p) => ({ ...p, clips: p.clips.map((c) => (c.id === clip.id ? fn(c) : c)) }));
  }, [ed, clip.id]);

  const start = useCallback(() => ed.beginGesture(), [ed]);

  const updateText = (patch: Partial<TextProps>) => live((c) => ({ ...c, text: { ...(c.text ?? ({} as TextProps)), ...patch } as TextProps }));

  const effectLibrary = useMemo(() => {
    const custom = ed.customPresets.effect as EffectPreset[];
    return [...custom, ...EFFECT_PRESETS];
  }, [ed.customPresets.effect]);

  const toggleKf = (prop: string) => {
    const val = propValue(clip, prop);
    commit((c) => toggleKeyframe(c, prop, localTime, val, "linear").clip);
  };

  const hasKfAt = (prop: string) => clip.keyframes.some((k) => k.property === prop && Math.abs(k.time - localTime) < 0.03);

  const removeSilence = () => {
    const buffer = clip.assetId ? ed.buffers[clip.assetId] : undefined;
    if (!buffer) {
      ed.notify("No decoded audio is available for this clip.", "warn");
      return;
    }
    const regions = detectSilence(buffer, -38, 0.35, 0.08);
    const result = cutSilencesFromClip(ed.project, clip, regions);
    if (result.removed <= 0.01) {
      ed.notify("No silent regions were found in this clip.", "info");
      return;
    }
    ed.apply(() => result.project, { select: [] });
    ed.notify(`Removed ${result.removed.toFixed(2)}s of silence and closed the gaps.`, "ok");
  };

  const tabs: { id: ClipTab; label: string }[] = [
    { id: "transform", label: "Transform" },
    { id: "effects", label: "Effects" },
    { id: "speed", label: "Speed" },
  ];
  if (clip.kind === "audio" || clip.kind === "video") tabs.push({ id: "audio", label: "Audio" });
  if (clip.kind === "text") tabs.push({ id: "text", label: "Text" });
  const activeTab: ClipTab = tabs.some((t) => t.id === tab) ? tab : "transform";

  const gradeKeys: (keyof Clip["grade"])[] = ["exposure", "contrast", "saturation", "temperature", "tint", "highlights", "shadows", "vignette", "blur"];
  const gradeLabels: Record<string, string> = {
    exposure: "Exposure", contrast: "Contrast", saturation: "Saturation", temperature: "Temperature", tint: "Tint", highlights: "Highlights", shadows: "Shadows", vignette: "Vignette", blur: "Blur",
  };
  const fonts = allFonts(ed.fonts);
  const t = clip.text;

  return (
    <aside className="insp-panel" aria-label="Inspector">
      <div className="insp-head">
        <div className="insp-head-top">
          <span className={`insp-kind kind-${clip.kind}`}>{clip.kind}</span>
          <input
            className="insp-name"
            value={clip.name}
            onFocus={start}
            onChange={(e) => live((c) => ({ ...c, name: e.target.value }))}
            aria-label="Clip name"
          />
        </div>
        <div className="insp-head-sub">
          <span>{fmtTime(clip.start, ed.project.fps)} → {fmtTime(clip.start + clip.duration, ed.project.fps)}</span>
          <span>{clip.duration.toFixed(2)}s</span>
          {ed.selection.length > 1 && <span>{ed.selection.length} selected</span>}
        </div>
      </div>
      <div className="insp-tabs" role="tablist" aria-label="Inspector tabs">
        {tabs.map((tb) => (
          <button key={tb.id} role="tab" aria-selected={activeTab === tb.id} className={`insp-tab ${activeTab === tb.id ? "active" : ""}`} onClick={() => setTab(tb.id)}>
            {tb.label}
          </button>
        ))}
      </div>
      <div className="insp-body">
        {activeTab === "transform" && (
          <>
            <section className="insp-section">
              <h4>Transform</h4>
              <RangeField label="Scale" value={clip.transform.scale} min={5} max={600} step={0.5} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, transform: { ...c.transform, scale: v } }))} />
              <RangeField label="Position X" value={clip.transform.x} min={-3000} max={3000} step={1} suffix="px" onStart={start} onChange={(v) => live((c) => ({ ...c, transform: { ...c.transform, x: v } }))} />
              <RangeField label="Position Y" value={clip.transform.y} min={-3000} max={3000} step={1} suffix="px" onStart={start} onChange={(v) => live((c) => ({ ...c, transform: { ...c.transform, y: v } }))} />
              <RangeField label="Rotation" value={clip.transform.rotation} min={-360} max={360} step={0.5} suffix="°" onStart={start} onChange={(v) => live((c) => ({ ...c, transform: { ...c.transform, rotation: v } }))} />
              <div className="insp-two">
                <RangeField label="Anchor X" value={clip.transform.anchorX} min={-100} max={100} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, transform: { ...c.transform, anchorX: v } }))} />
                <RangeField label="Anchor Y" value={clip.transform.anchorY} min={-100} max={100} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, transform: { ...c.transform, anchorY: v } }))} />
              </div>
              <div className="insp-inline">
                <button className={`insp-toggle-btn ${clip.transform.flipH ? "on" : ""}`} onClick={() => commit((c) => ({ ...c, transform: { ...c.transform, flipH: !c.transform.flipH } }))}>⇆ Flip H</button>
                <button className={`insp-toggle-btn ${clip.transform.flipV ? "on" : ""}`} onClick={() => commit((c) => ({ ...c, transform: { ...c.transform, flipV: !c.transform.flipV } }))}>⇅ Flip V</button>
              </div>
              <SelectField
                label="Blend mode"
                value={clip.blendMode}
                options={[
                  { value: "normal", label: "Normal" },
                  { value: "multiply", label: "Multiply" },
                  { value: "screen", label: "Screen" },
                  { value: "overlay", label: "Overlay" },
                  { value: "add", label: "Add" },
                ]}
                onChange={(v) => commit((c) => ({ ...c, blendMode: v as BlendMode }))}
              />
              <RangeField label="Opacity" value={clip.opacity} min={0} max={100} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, opacity: v }))} />
            </section>

            <section className="insp-section">
              <h4>Color grade</h4>
              {gradeKeys.map((key) => (
                <RangeField
                  key={key}
                  label={gradeLabels[key]}
                  value={clip.grade[key]}
                  min={key === "blur" || key === "vignette" ? 0 : -100}
                  max={100}
                  step={1}
                  onStart={start}
                  onChange={(v) => live((c) => ({ ...c, grade: { ...c.grade, [key]: v } }))}
                />
              ))}
              <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, grade: { ...c.grade, exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, highlights: 0, shadows: 0, vignette: 0, blur: 0 } }))}>
                Reset grade
              </button>
            </section>

            {clip.kind !== "text" && (
              <section className="insp-section">
                <h4>Crop</h4>
                <div className="insp-two">
                  <RangeField label="Top" value={clip.crop.top} min={0} max={45} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, crop: { ...c.crop, top: v } }))} />
                  <RangeField label="Bottom" value={clip.crop.bottom} min={0} max={45} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, crop: { ...c.crop, bottom: v } }))} />
                  <RangeField label="Left" value={clip.crop.left} min={0} max={45} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, crop: { ...c.crop, left: v } }))} />
                  <RangeField label="Right" value={clip.crop.right} min={0} max={45} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, crop: { ...c.crop, right: v } }))} />
                </div>
              </section>
            )}

            {clip.kind !== "text" && (
              <section className="insp-section">
                <h4>Chroma key</h4>
                <Toggle label="Enable green screen key" checked={clip.chroma.enabled} onChange={(v) => commit((c) => ({ ...c, chroma: { ...c.chroma, enabled: v } }))} />
                <div className="insp-color-row">
                  <span>Key color</span>
                  <input type="color" value={clip.chroma.color} onChange={(e) => commit((c) => ({ ...c, chroma: { ...c.chroma, color: e.target.value } }))} aria-label="Chroma key color" />
                  {["#00ff00", "#00b140", "#0066ff"].map((col) => (
                    <button key={col} className="insp-swatch" style={{ background: col }} onClick={() => commit((c) => ({ ...c, chroma: { ...c.chroma, color: col, enabled: true } }))} title={`Key ${col}`} aria-label={`Key color ${col}`} />
                  ))}
                </div>
                <RangeField label="Tolerance" value={clip.chroma.tolerance} min={0.01} max={1} step={0.01} suffix="" onStart={start} onChange={(v) => live((c) => ({ ...c, chroma: { ...c.chroma, tolerance: v } }))} />
                <RangeField label="Spill removal" value={clip.chroma.spill} min={0} max={1} step={0.01} suffix="" onStart={start} onChange={(v) => live((c) => ({ ...c, chroma: { ...c.chroma, spill: v } }))} />
              </section>
            )}

            <section className="insp-section">
              <h4>Keyframes <span className="insp-count">{clip.keyframes.length}</span></h4>
              <p className="insp-note">Playhead is at <b>{localTime.toFixed(2)}s</b> of this clip. Click a property to add or remove a keyframe here.</p>
              <div className="insp-kf-props">
                {KF_PROPS.map((p) => (
                  <button key={p} className={`insp-kf-chip ${hasKfAt(p) ? "active" : ""}`} onClick={() => toggleKf(p)} title={`Toggle “${p}” keyframe at the playhead`}>
                    ◆ {p}
                  </button>
                ))}
              </div>
              {clip.keyframes.length > 0 && (
                <div className="insp-kf-list">
                  {[...clip.keyframes].sort((a, b) => a.time - b.time).map((kf) => (
                    <div key={kf.id} className="insp-kf-row">
                      <span className="insp-kf-prop">{kf.property}</span>
                      <input
                        className="insp-num"
                        type="number"
                        step={0.05}
                        min={0}
                        max={clip.duration}
                        value={Number(kf.time.toFixed(2))}
                        title="Keyframe time (seconds from clip start)"
                        onChange={(e) => live((c) => ({ ...c, keyframes: c.keyframes.map((k) => (k.id === kf.id ? { ...k, time: clamp(Number(e.target.value) || 0, 0, c.duration) } : k)) }))}
                      />
                      <input
                        className="insp-num"
                        type="number"
                        step={1}
                        value={Number(kf.value.toFixed(2))}
                        title="Keyframe value"
                        onChange={(e) => live((c) => ({ ...c, keyframes: c.keyframes.map((k) => (k.id === kf.id ? { ...k, value: Number(e.target.value) || 0 } : k)) }))}
                      />
                      <select
                        value={kf.easing}
                        title="Easing to the next keyframe"
                        onChange={(e) => commit((c) => ({ ...c, keyframes: c.keyframes.map((k) => (k.id === kf.id ? { ...k, easing: e.target.value as Easing } : k)) }))}
                      >
                        <option value="linear">Linear</option>
                        <option value="easeIn">Ease in</option>
                        <option value="easeOut">Ease out</option>
                        <option value="bezier">Smooth</option>
                      </select>
                      <button className="insp-x" title="Delete keyframe" onClick={() => commit((c) => ({ ...c, keyframes: c.keyframes.filter((k) => k.id !== kf.id) }))}>✕</button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === "effects" && (
          <>
            <section className="insp-section">
              <h4>Effect stack <span className="insp-count">{clip.effects.length}/4</span></h4>
              {clip.effects.length === 0 && <p className="insp-note">No effects on this clip yet. Add one below or click a card in the Effects tab.</p>}
              {clip.effects.map((fx, i) => (
                <div key={fx.uid} className="insp-fx-item">
                  <div className="insp-fx-head">
                    <strong>{fx.name}</strong>
                    <div className="insp-fx-actions">
                      <button className="insp-x" title="Move up" disabled={i === 0} onClick={() => commit((c) => { const list = [...c.effects]; [list[i - 1], list[i]] = [list[i], list[i - 1]]; return { ...c, effects: list }; })}>↑</button>
                      <button className="insp-x" title="Move down" disabled={i === clip.effects.length - 1} onClick={() => commit((c) => { const list = [...c.effects]; [list[i + 1], list[i]] = [list[i], list[i + 1]]; return { ...c, effects: list }; })}>↓</button>
                      <button className="insp-x danger" title="Remove effect" onClick={() => commit((c) => ({ ...c, effects: c.effects.filter((f) => f.uid !== fx.uid) }))}>✕</button>
                    </div>
                  </div>
                  <RangeField label="Amount" value={fx.amount} min={0} max={100} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, effects: c.effects.map((f) => (f.uid === fx.uid ? { ...f, amount: v } : f)) }))} />
                  <span className="insp-fx-shader">{fx.shader}</span>
                </div>
              ))}
            </section>
            <section className="insp-section">
              <h4>Add effect</h4>
              <div className="insp-add-row">
                <select value={fxChoice} onChange={(e) => setFxChoice(e.target.value)} aria-label="Effect to add">
                  {EFFECT_CATEGORIES.map((cat) => (
                    <optgroup key={cat.id} label={cat.label}>
                      {effectLibrary
                        .filter((p) => p.category === cat.id)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}{p.custom ? " (custom)" : ""}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  className="insp-btn"
                  onClick={() => {
                    const preset = effectLibrary.find((p) => p.id === fxChoice);
                    if (!preset) return;
                    if (clip.effects.length >= 4) {
                      ed.notify("A clip can stack up to 4 effects. Remove one first.", "warn");
                      return;
                    }
                    commit((c) => applyEffect(c, preset));
                    ed.notify(`Added ${preset.name}.`, "ok");
                  }}
                >
                  ＋ Add
                </button>
              </div>
            </section>
          </>
        )}

        {activeTab === "speed" && (
          <>
            <section className="insp-section">
              <h4>Speed &amp; direction</h4>
              <RangeField label="Speed" value={clip.speed} min={0.1} max={8} step={0.05} suffix="×" onStart={start} onChange={(v) => live((c) => ({ ...c, speed: v }))} />
              <div className="insp-inline">
                <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, speed: 0.5 }))}>0.5×</button>
                <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, speed: 1 }))}>1×</button>
                <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, speed: 2 }))}>2×</button>
                <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, speed: 4 }))}>4×</button>
              </div>
              <Toggle label="Reverse playback" checked={clip.reverse} onChange={(v) => commit((c) => ({ ...c, reverse: v }))} />
              <RangeField label="Duration" value={clip.duration} min={0.1} max={600} step={0.05} suffix="s" onStart={start} onChange={(v) => live((c) => ({ ...c, duration: Math.max(0.1, v) }))} />
              <p className="insp-note">Source span: {clip.inPoint.toFixed(2)}s → {(clip.inPoint + clip.duration * clip.speed).toFixed(2)}s of media{asset ? ` (${assetDur.toFixed(2)}s available)` : ""}.</p>
            </section>
            <section className="insp-section">
              <h4>Freeze frame</h4>
              {clip.freezeAt != null ? (
                <div className="insp-inline">
                  <span className="insp-freeze-pill">❄ Frozen at {clip.freezeAt.toFixed(2)}s</span>
                  <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, freezeAt: null }))}>Unfreeze</button>
                </div>
              ) : (
                <button
                  className="insp-btn"
                  disabled={clip.kind !== "video"}
                  onClick={() => {
                    const frozen = sourceTimeAt(clip, localTime, assetDur);
                    commit((c) => ({ ...c, freezeAt: frozen }));
                    ed.notify(`Frozen frame set at ${frozen.toFixed(2)}s. Drag the clip edge to hold it longer.`, "ok");
                  }}
                >
                  ❄ Freeze frame at playhead
                </button>
              )}
              {clip.kind !== "video" && <p className="insp-note">Freeze frames work on video clips.</p>}
            </section>
            <section className="insp-section">
              <h4>Speed ramp</h4>
              {clip.speedRamp && clip.speedRamp.length >= 2 ? (
                <>
                  <p className="insp-note">Ramp points run from clip start (0) to clip end (1).</p>
                  <div className="insp-kf-list">
                    {clip.speedRamp.map((pt, i) => (
                      <div key={i} className="insp-kf-row ramp">
                        <span className="insp-kf-prop">Point {i + 1}</span>
                        <input
                          className="insp-num"
                          type="number"
                          step={0.05}
                          min={0}
                          max={1}
                          value={pt.t}
                          title="Position in the clip (0 = start, 1 = end)"
                          onChange={(e) => live((c) => ({ ...c, speedRamp: c.speedRamp?.map((p, pi) => (pi === i ? { ...p, t: clamp(Number(e.target.value) || 0, 0, 1) } : p)) }))}
                        />
                        <input
                          className="insp-num"
                          type="number"
                          step={0.1}
                          min={0.1}
                          max={8}
                          value={pt.speed}
                          title="Speed at this point"
                          onChange={(e) => live((c) => ({ ...c, speedRamp: c.speedRamp?.map((p, pi) => (pi === i ? { ...p, speed: clamp(Number(e.target.value) || 1, 0.1, 8) } : p)) }))}
                        />
                        <span className="insp-kf-unit">×</span>
                        <button className="insp-x danger" title="Remove ramp point" onClick={() => commit((c) => ({ ...c, speedRamp: c.speedRamp?.filter((_, pi) => pi !== i) }))}>✕</button>
                      </div>
                    ))}
                  </div>
                  <div className="insp-inline">
                    <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, speedRamp: [...(c.speedRamp ?? []), { t: 0.5, speed: 1 }].sort((a, b) => a.t - b.t) }))}>＋ Add point</button>
                    <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, speedRamp: undefined }))}>Clear ramp</button>
                  </div>
                </>
              ) : (
                <button className="insp-btn" onClick={() => commit((c) => ({ ...c, speedRamp: [{ t: 0, speed: 1 }, { t: 0.5, speed: 2 }, { t: 1, speed: 0.5 }], freezeAt: null }))}>
                  Create speed ramp
                </button>
              )}
            </section>
          </>
        )}

        {activeTab === "audio" && clip.kind !== "text" && (
          <>
            <section className="insp-section">
              <h4>Level &amp; fades</h4>
              <RangeField label="Gain" value={clip.audio.gainDb} min={-60} max={12} step={0.5} suffix="dB" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, gainDb: v } }))} />
              <RangeField label="Pan" value={clip.audio.pan} min={-100} max={100} step={1} suffix="" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, pan: v } }))} />
              <div className="insp-two">
                <RangeField label="Fade in" value={clip.audio.fadeIn} min={0} max={Math.min(10, clip.duration)} step={0.05} suffix="s" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, fadeIn: v } }))} />
                <RangeField label="Fade out" value={clip.audio.fadeOut} min={0} max={Math.min(10, clip.duration)} step={0.05} suffix="s" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, fadeOut: v } }))} />
              </div>
              <SelectField label="Fade curve" value={clip.audio.fadeCurve} options={[{ value: "linear", label: "Linear" }, { value: "logarithmic", label: "Logarithmic" }]} onChange={(v) => commit((c) => ({ ...c, audio: { ...c.audio, fadeCurve: v as "linear" | "logarithmic" } }))} />
              <RangeField label="Pitch / rate" value={clip.audio.pitchRate} min={0.25} max={3} step={0.05} suffix="×" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, pitchRate: v } }))} />
              <RangeField label="Noise gate" value={clip.audio.gateDb} min={-90} max={0} step={1} suffix="dB" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, gateDb: v } }))} />
              <p className="insp-note">Gate at −90 dB is off. Higher values cut quiet parts harder.</p>
              <RangeField label="Reverb send" value={clip.audio.reverb} min={0} max={100} step={1} suffix="%" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, reverb: v } }))} />
            </section>
            <section className="insp-section">
              <h4>3-band EQ</h4>
              <RangeField label="Low gain" value={clip.audio.eq.lowGain} min={-24} max={24} step={0.5} suffix="dB" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, eq: { ...c.audio.eq, lowGain: v } } }))} />
              <RangeField label="Low shelf" value={clip.audio.eq.lowFreq} min={40} max={800} step={5} suffix="Hz" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, eq: { ...c.audio.eq, lowFreq: v } } }))} />
              <RangeField label="Mid gain" value={clip.audio.eq.midGain} min={-24} max={24} step={0.5} suffix="dB" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, eq: { ...c.audio.eq, midGain: v } } }))} />
              <RangeField label="Mid frequency" value={clip.audio.eq.midFreq} min={200} max={8000} step={10} suffix="Hz" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, eq: { ...c.audio.eq, midFreq: v } } }))} />
              <RangeField label="Mid Q" value={clip.audio.eq.midQ} min={0.1} max={10} step={0.1} suffix="" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, eq: { ...c.audio.eq, midQ: v } } }))} />
              <RangeField label="High gain" value={clip.audio.eq.highGain} min={-24} max={24} step={0.5} suffix="dB" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, eq: { ...c.audio.eq, highGain: v } } }))} />
              <RangeField label="High shelf" value={clip.audio.eq.highFreq} min={2000} max={16000} step={50} suffix="Hz" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, eq: { ...c.audio.eq, highFreq: v } } }))} />
            </section>
            <section className="insp-section">
              <h4>Compressor</h4>
              <Toggle label="Enable compressor" checked={clip.audio.compressor.enabled} onChange={(v) => commit((c) => ({ ...c, audio: { ...c.audio, compressor: { ...c.audio.compressor, enabled: v } } }))} />
              <RangeField label="Threshold" value={clip.audio.compressor.threshold} min={-60} max={0} step={0.5} suffix="dB" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, compressor: { ...c.audio.compressor, threshold: v } } }))} />
              <RangeField label="Ratio" value={clip.audio.compressor.ratio} min={1} max={20} step={0.5} suffix=":1" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, compressor: { ...c.audio.compressor, ratio: v } } }))} />
              <div className="insp-two">
                <RangeField label="Attack" value={clip.audio.compressor.attack} min={0} max={0.5} step={0.005} suffix="s" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, compressor: { ...c.audio.compressor, attack: v } } }))} />
                <RangeField label="Release" value={clip.audio.compressor.release} min={0.01} max={1} step={0.01} suffix="s" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, compressor: { ...c.audio.compressor, release: v } } }))} />
              </div>
              <RangeField label="Knee" value={clip.audio.compressor.knee} min={0} max={40} step={1} suffix="dB" onStart={start} onChange={(v) => live((c) => ({ ...c, audio: { ...c.audio, compressor: { ...c.audio.compressor, knee: v } } }))} />
            </section>
            <section className="insp-section">
              <h4>Cleanup</h4>
              <button className="insp-btn" disabled={clip.kind !== "audio" || !clip.assetId || !ed.buffers[clip.assetId]} onClick={removeSilence} title="Detect silent regions in the source and remove them from this clip">
                ✂ Remove silent regions
              </button>
              <p className="insp-note">{clip.kind === "audio" ? "Scans the decoded source for quiet gaps, trims them out and closes the gap on this track." : "Silence removal is available on audio clips."}</p>
              <button className="insp-btn ghost" onClick={() => commit((c) => ({ ...c, audio: { ...defaultAudio(), fadeIn: c.audio.fadeIn, fadeOut: c.audio.fadeOut } }))}>
                Reset audio processing
              </button>
            </section>
          </>
        )}

        {activeTab === "text" && clip.kind === "text" && t && (
          <>
            <section className="insp-section">
              <h4>Content</h4>
              <textarea
                className="insp-textarea"
                rows={3}
                value={t.content}
                onFocus={start}
                onChange={(e) => updateText({ content: e.target.value })}
                placeholder="Type your text…"
                aria-label="Text content"
              />
              <div className="insp-font-preview" style={{ fontFamily: t.fontFamily, fontWeight: t.fontWeight, fontStyle: t.italic ? "italic" : "normal", color: t.color }}>
                {t.content || "Preview"}
              </div>
            </section>
            <section className="insp-section">
              <h4>Typography</h4>
              <SelectField
                label="Font"
                value={t.fontFamily}
                options={fonts.map((f) => ({ value: f.stack, label: `${f.name}${f.custom ? " · custom" : ""}` }))}
                onChange={(v) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), fontFamily: v } }))}
              />
              <SelectField
                label="Weight"
                value={String(t.fontWeight)}
                options={[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => ({ value: String(w), label: String(w) }))}
                onChange={(v) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), fontWeight: Number(v) } }))}
              />
              <RangeField label="Font size" value={t.fontSize} min={16} max={400} step={1} suffix="px" onStart={start} onChange={(v) => updateText({ fontSize: v })} />
              <RangeField label="Letter spacing" value={t.letterSpacing} min={-5} max={40} step={0.5} suffix="px" onStart={start} onChange={(v) => updateText({ letterSpacing: v })} />
              <RangeField label="Line height" value={t.lineHeight} min={0.8} max={2.4} step={0.02} suffix="" onStart={start} onChange={(v) => updateText({ lineHeight: v })} />
              <RangeField label="Padding" value={t.padding} min={0} max={120} step={1} suffix="px" onStart={start} onChange={(v) => updateText({ padding: v })} />
              <div className="insp-inline">
                {(["left", "center", "right"] as const).map((al) => (
                  <button key={al} className={`insp-toggle-btn ${t.align === al ? "on" : ""}`} onClick={() => commit((c) => ({ ...c, text: { ...(c.text as TextProps), align: al } }))}>
                    {al === "left" ? "⯇ Left" : al === "center" ? "≡ Center" : "Right ⯈"}
                  </button>
                ))}
              </div>
              <div className="insp-inline">
                <Toggle label="Uppercase" checked={t.uppercase} onChange={(v) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), uppercase: v } }))} />
                <Toggle label="Italic" checked={t.italic} onChange={(v) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), italic: v } }))} />
              </div>
              <div className="insp-inline">
                <Toggle label="Shadow" checked={t.shadow} onChange={(v) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), shadow: v } }))} />
                <Toggle label="Typewriter" checked={Boolean(t.typewriter)} onChange={(v) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), typewriter: v } }))} />
                <Toggle label="Karaoke" checked={Boolean(t.karaoke)} onChange={(v) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), karaoke: v } }))} />
              </div>
            </section>
            <section className="insp-section">
              <h4>Colors</h4>
              <div className="insp-color-row">
                <span>Text</span>
                <input type="color" value={t.color} onChange={(e) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), color: e.target.value } }))} aria-label="Text color" />
                <span className="insp-color-hex">{t.color}</span>
              </div>
              <div className="insp-color-row">
                <span>Background</span>
                <input type="color" value={t.bgColor} onChange={(e) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), bgColor: e.target.value } }))} aria-label="Background color" />
                <span className="insp-color-hex">{t.bgColor}</span>
              </div>
              <RangeField label="Background opacity" value={t.bgOpacity} min={0} max={1} step={0.01} suffix="" onStart={start} onChange={(v) => updateText({ bgOpacity: v })} />
              <div className="insp-color-row">
                <span>Accent</span>
                <input type="color" value={t.accentColor ?? "#facc15"} onChange={(e) => commit((c) => ({ ...c, text: { ...(c.text as TextProps), accentColor: e.target.value } }))} aria-label="Accent color" />
                <span className="insp-color-hex">{t.accentColor ?? "none"}</span>
                {t.accentColor && (
                  <button className="insp-x" title="Remove accent color" onClick={() => commit((c) => ({ ...c, text: { ...(c.text as TextProps), accentColor: undefined } }))}>✕</button>
                )}
              </div>
              <p className="insp-note">Accent colors the karaoke words and the left bar of lower thirds.</p>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}

function ProjectPanel() {
  const ed = useEditor();
  const { time } = usePlayback();
  const p = ed.project;
  const start = useCallback(() => ed.beginGesture(), [ed]);
  const live = useCallback((fn: (proj: Project) => Project) => ed.live(fn), [ed]);
  const commit = useCallback((fn: (proj: Project) => Project) => ed.apply(fn), [ed]);

  const setAspect = (id: AspectId) => {
    if (id === "custom") {
      commit((proj) => ({ ...proj, aspect: "custom" }));
      return;
    }
    const size = ASPECT_SIZES[id];
    commit((proj) => ({ ...proj, aspect: id, width: size.width, height: size.height }));
  };

  const contentEnd = p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
  const addMarker = () => {
    const t = Math.round(time * 100) / 100;
    commit((proj) => ({
      ...proj,
      markers: [...proj.markers, { id: uid("mk"), time: t, label: `Marker ${proj.markers.length + 1}`, color: "#f59e0b" } as Marker],
    }));
  };
  const kinds: { kind: TrackKind; label: string }[] = [
    { kind: "video", label: "＋ Video track" },
    { kind: "audio", label: "＋ Audio track" },
    { kind: "text", label: "＋ Text track" },
  ];

  return (
    <aside className="insp-panel" aria-label="Project inspector">
      <div className="insp-head">
        <div className="insp-head-top">
          <span className="insp-kind kind-project">PROJECT</span>
          <input
            className="insp-name"
            value={p.title}
            onFocus={start}
            onChange={(e) => live((proj) => ({ ...proj, title: e.target.value }))}
            aria-label="Project title"
          />
        </div>
        <div className="insp-head-sub">
          <span>{p.clips.length} clips · {p.tracks.length} tracks</span>
          <span>{contentEnd.toFixed(1)}s</span>
        </div>
      </div>
      <div className="insp-body">
        <p className="insp-note">Nothing is selected. Pick a clip on the timeline or in the preview to edit its properties. Project settings are below.</p>
        <section className="insp-section">
          <h4>Canvas</h4>
          <div className="insp-inline wrap">
            {(["16:9", "9:16", "1:1", "4:5", "21:9", "custom"] as AspectId[]).map((id) => (
              <button key={id} className={`insp-toggle-btn ${p.aspect === id ? "on" : ""}`} onClick={() => setAspect(id)}>
                {id === "custom" ? "Custom" : id}
              </button>
            ))}
          </div>
          <div className="insp-two">
            <label className="insp-select">
              <span>Width</span>
              <input
                className="insp-num wide"
                type="number"
                min={160}
                max={7680}
                step={2}
                value={p.width}
                onFocus={start}
                onChange={(e) => {
                  const w = clamp(Number(e.target.value) || p.width, 160, 7680);
                  live((proj) => ({ ...proj, width: w, aspect: aspectFromSize(w, proj.height) }));
                }}
              />
            </label>
            <label className="insp-select">
              <span>Height</span>
              <input
                className="insp-num wide"
                type="number"
                min={160}
                max={7680}
                step={2}
                value={p.height}
                onFocus={start}
                onChange={(e) => {
                  const h = clamp(Number(e.target.value) || p.height, 160, 7680);
                  live((proj) => ({ ...proj, height: h, aspect: aspectFromSize(proj.width, h) }));
                }}
              />
            </label>
          </div>
          <SelectField label="Frame rate" value={String(p.fps)} options={[{ value: "24", label: "24 fps · Cinema" }, { value: "30", label: "30 fps · Standard" }, { value: "60", label: "60 fps · Smooth" }]} onChange={(v) => commit((proj) => ({ ...proj, fps: Number(v) as 24 | 30 | 60 }))} />
          <RangeField label="Timeline length" value={p.duration} min={1} max={3600} step={1} suffix="s" onStart={start} onChange={(v) => live((proj) => ({ ...proj, duration: Math.max(1, v) }))} />
          <p className="insp-note">The timeline grows automatically when clips extend past {timelineLength(p).toFixed(0)}s.</p>
        </section>

        <section className="insp-section">
          <h4>Tracks</h4>
          <div className="insp-track-list">
            {p.tracks.map((tr) => {
              const count = p.clips.filter((c) => c.trackId === tr.id).length;
              return (
                <div key={tr.id} className="insp-track-row">
                  <span className={`tl-track-badge ${tr.kind}`}>{tr.name}</span>
                  <span className="insp-track-meta">{tr.kind} · {count} clip{count === 1 ? "" : "s"}</span>
                  <button className="insp-x danger" title="Remove track and its clips" onClick={() => ed.removeTrack(tr.id)}>✕</button>
                </div>
              );
            })}
          </div>
          <div className="insp-inline wrap">
            {kinds.map((k) => (
              <button key={k.kind} className="insp-btn ghost" onClick={() => ed.addTrack(k.kind)}>
                {k.label}
              </button>
            ))}
          </div>
        </section>

        <section className="insp-section">
          <h4>Markers <span className="insp-count">{p.markers.length}</span></h4>
          {p.markers.length === 0 && <p className="insp-note">Press M or use + Marker in the timeline toolbar to add markers.</p>}
          {[...p.markers].sort((a, b) => a.time - b.time).map((m) => (
            <div key={m.id} className="insp-marker-row">
              <input type="color" value={m.color} aria-label="Marker color" onChange={(e) => commit((proj) => ({ ...proj, markers: proj.markers.map((x) => (x.id === m.id ? { ...x, color: e.target.value } : x)) }))} />
              <input className="insp-input" value={m.label} aria-label="Marker label" onFocus={start} onChange={(e) => live((proj) => ({ ...proj, markers: proj.markers.map((x) => (x.id === m.id ? { ...x, label: e.target.value } : x)) }))} />
              <input
                className="insp-num"
                type="number"
                min={0}
                step={0.1}
                value={Number(m.time.toFixed(2))}
                aria-label="Marker time"
                onFocus={start}
                onChange={(e) => live((proj) => ({ ...proj, markers: proj.markers.map((x) => (x.id === m.id ? { ...x, time: Math.max(0, Number(e.target.value) || 0) } : x)) }))}
              />
              <button className="insp-x" title="Jump to marker" onClick={() => ed.seek(m.time)}>→</button>
              <button className="insp-x danger" title="Delete marker" onClick={() => commit((proj) => ({ ...proj, markers: proj.markers.filter((x) => x.id !== m.id) }))}>✕</button>
            </div>
          ))}
          <button className="insp-btn" onClick={addMarker}>＋ Add marker at playhead</button>
        </section>

        <section className="insp-section">
          <h4>Quick help</h4>
          <ul className="insp-help">
            <li><b>Space</b> play / pause</li>
            <li><b>B</b> split at playhead</li>
            <li><b>M</b> add marker</li>
            <li><b>Ctrl/⌘ K</b> Air Control</li>
            <li><b>?</b> shortcut reference</li>
          </ul>
        </section>
      </div>
    </aside>
  );
}

export function Inspector() {
  const ed = useEditor();
  if (ed.selectedClip) return <ClipInspector clip={ed.selectedClip} />;
  return <ProjectPanel />;
}


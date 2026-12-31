"use client";

import React, { useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS } from "@/lib/types";
import { eventToCombo, normalizeKey } from "@/lib/utils";
import { useEditor } from "./EditorContext";
import { SHORTCUT_ACTIONS, SHORTCUT_GROUPS, prettyCombo } from "./shortcuts";

type TabId = "theme" | "layout" | "shortcuts" | "appearance" | "export";

const TABS: { id: TabId; label: string }[] = [
  { id: "theme", label: "Theme" },
  { id: "layout", label: "Layout" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "appearance", label: "Appearance" },
  { id: "export", label: "Export" },
];

const ACCENTS: { name: string; color: string }[] = [
  { name: "Soft Violet", color: "#7C3AED" },
  { name: "Electric Indigo", color: "#4F46E5" },
  { name: "Ocean Blue", color: "#2563EB" },
  { name: "Cyan Pop", color: "#0891B2" },
  { name: "Emerald", color: "#059669" },
  { name: "Sunset", color: "#EA580C" },
  { name: "Rose", color: "#E11D48" },
  { name: "Fuchsia", color: "#C026D3" },
  { name: "Amber", color: "#B45309" },
  { name: "Graphite", color: "#475569" },
];

const LAYOUTS: { id: string; name: string; desc: string }[] = [
  { id: "default", name: "Default", desc: "Library left, preview over the timeline, inspector right." },
  { id: "vertical", name: "Vertical Split", desc: "Wider side panels and a more balanced preview." },
  { id: "wide", name: "Wide Canvas", desc: "A large program monitor for framing and colour." },
  { id: "compact", name: "Compact Studio", desc: "Trimmed panels that keep controls close on small screens." },
  { id: "minimal", name: "Minimal Focus", desc: "The essentials only: preview, timeline and quick access." },
  { id: "custom", name: "Custom (saved)", desc: "Remembers the panel sizes you drag into place." },
];

function CustomRange({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="cust-range">
      <span className="cust-range-head">
        <span>{label}</span>
        <b>{Number(value.toFixed(step < 1 ? 2 : 0))}{suffix ?? ""}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </label>
  );
}

export function CustomizeModal({ open, onClose, initialTab }: { open: boolean; onClose: () => void; initialTab?: TabId }) {
  const ed = useEditor();
  const edRef = useRef(ed);
  edRef.current = ed;
  const [tab, setTab] = useState<TabId>("theme");
  const [capturing, setCapturing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab && TABS.some((t) => t.id === initialTab) ? initialTab : "theme");
      setCapturing(null);
      setNotice(null);
    }
  }, [open, initialTab]);

  // Escape closes the dialog (unless we are capturing a shortcut).
  useEffect(() => {
    if (!open || capturing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, capturing, onClose]);

  // Shortcut capture: the next key combination becomes the binding.
  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setCapturing(null);
        return;
      }
      if (["Control", "Meta", "Alt", "Shift"].includes(e.key)) return;
      const combo = normalizeKey(eventToCombo(e));
      const shortcuts: Record<string, string> = { ...edRef.current.settings.shortcuts };
      let conflictLabel: string | null = null;
      for (const [id, c] of Object.entries(shortcuts)) {
        if (id !== capturing && c && normalizeKey(c) === combo) {
          shortcuts[id] = "";
          conflictLabel = SHORTCUT_ACTIONS.find((a) => a.id === id)?.label ?? id;
          break;
        }
      }
      shortcuts[capturing] = combo;
      edRef.current.updateSettings({ shortcuts });
      setCapturing(null);
      setNotice(
        conflictLabel
          ? `“${prettyCombo(combo)}” was moved from “${conflictLabel}”. That action is now unassigned.`
          : `Assigned “${prettyCombo(combo)}”.`,
      );
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [capturing]);

  if (!open) return null;
  const s = ed.settings;

  const resetShortcuts = () => {
    ed.updateSettings({ shortcuts: { ...DEFAULT_SETTINGS.shortcuts } });
    setNotice("All shortcuts were reset to their defaults.");
    setCapturing(null);
  };

  const unassign = (id: string) => {
    ed.updateSettings({ shortcuts: { ...s.shortcuts, [id]: "" } });
    setNotice(`Removed the shortcut for “${SHORTCUT_ACTIONS.find((a) => a.id === id)?.label ?? id}”.`);
  };

  const customLayout = s.customLayout as { left?: number; right?: number; top?: number } | undefined;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !capturing) onClose(); }}>
      <div className="modal-card cust-modal" role="dialog" aria-modal="true" aria-label="Customize VesperCut">
        <div className="modal-head">
          <div>
            <h3>Customize VesperCut</h3>
            <p>Make the studio yours. Every change applies live and is saved on this device.</p>
          </div>
          <button className="modal-x" onClick={onClose} aria-label="Close customize" disabled={Boolean(capturing)}>✕</button>
        </div>
        <div className="cust-tabs" role="tablist" aria-label="Customize sections">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`cust-tab ${tab === t.id ? "active" : ""}`} onClick={() => { setTab(t.id); setCapturing(null); setNotice(null); }}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="modal-body cust-body">
          {tab === "theme" && (
            <section className="cust-section">
              <h4>Appearance mode</h4>
              <div className="cust-theme-cards">
                {(["light", "dark"] as const).map((mode) => (
                  <button key={mode} className={`cust-theme-card ${s.theme === mode ? "active" : ""}`} onClick={() => ed.updateSettings({ theme: mode })}>
                    <span className={`cust-theme-swatch ${mode}`}>
                      <i /><i /><i />
                    </span>
                    <strong>{mode === "light" ? "Daylight" : "Studio Dark"}</strong>
                    <em>{mode === "light" ? "Bright paper panels with soft violet accents." : "Low-light editing with a deep ink workspace."}</em>
                  </button>
                ))}
              </div>
              <h4>Accent color</h4>
              <div className="cust-accents">
                {ACCENTS.map((a) => (
                  <button
                    key={a.color}
                    className={`cust-accent ${s.accent.toLowerCase() === a.color.toLowerCase() ? "active" : ""}`}
                    onClick={() => ed.updateSettings({ accent: a.color, accentName: a.name })}
                    title={a.name}
                  >
                    <span style={{ background: a.color }} />
                    <em>{a.name}</em>
                  </button>
                ))}
              </div>
              <div className="cust-accent-custom">
                <label>
                  <span>Custom accent</span>
                  <input type="color" value={s.accent} onChange={(e) => ed.updateSettings({ accent: e.target.value, accentName: "Custom" })} aria-label="Custom accent color" />
                </label>
                <span className="cust-muted">Current: {s.accentName} · {s.accent}</span>
              </div>
            </section>
          )}

          {tab === "layout" && (
            <section className="cust-section">
              <h4>Workspace layout</h4>
              <p className="cust-muted">Pick a starting arrangement, then drag the panel dividers to dock things where you like. Choose <b>Custom</b> to save your own sizes.</p>
              <div className="cust-layouts">
                {LAYOUTS.map((l) => (
                  <button key={l.id} className={`cust-layout-card ${s.layout === l.id ? "active" : ""}`} onClick={() => ed.updateSettings({ layout: l.id as typeof s.layout, ...(l.id === "custom" ? {} : { customLayout: undefined }) })}>
                    <span className={`cust-layout-wire wire-${l.id}`}>
                      <i /><i /><i />
                    </span>
                    <strong>{l.name}</strong>
                    <em>{l.desc}</em>
                  </button>
                ))}
              </div>
              {customLayout && (
                <p className="cust-muted">
                  Saved custom sizes: library {Math.round(customLayout.left ?? 0)}% · centre {Math.round(100 - (customLayout.left ?? 0) - (customLayout.right ?? 0))}% · inspector {Math.round(customLayout.right ?? 0)}% · preview {Math.round(customLayout.top ?? 0)}%.
                </p>
              )}
            </section>
          )}

          {tab === "shortcuts" && (
            <section className="cust-section">
              <div className="cust-shortcut-top">
                <div>
                  <h4>Keyboard shortcuts</h4>
                  <p className="cust-muted">Click a shortcut, then press the new key combination. Esc cancels. If a combination is already in use, it moves from the other action so there are never duplicate bindings.</p>
                </div>
                <button className="btn-secondary" onClick={resetShortcuts}>Reset to defaults</button>
              </div>
              {notice && <div className="cust-notice" role="status">{notice}</div>}
              <div className="cust-shortcuts">
                {SHORTCUT_GROUPS.map((group) => (
                  <div key={group} className="cust-shortcut-group">
                    <h5>{group}</h5>
                    {SHORTCUT_ACTIONS.filter((a) => a.group === group).map((a) => {
                      const combo = s.shortcuts[a.id] ?? "";
                      const isCap = capturing === a.id;
                      return (
                        <div key={a.id} className={`cust-shortcut-row ${isCap ? "capturing" : ""}`}>
                          <span className="cust-shortcut-label">
                            <strong>{a.label}</strong>
                            <em>{a.description}</em>
                          </span>
                          <button className={`cust-combo ${combo ? "" : "unbound"}`} onClick={() => { setCapturing(isCap ? null : a.id); setNotice(null); }} title="Click, then press the new keys">
                            {isCap ? "Press keys…" : prettyCombo(combo)}
                          </button>
                          <button className="cust-unassign" onClick={() => unassign(a.id)} disabled={!combo} title="Remove this shortcut">✕</button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === "appearance" && (
            <section className="cust-section">
              <h4>Workspace appearance</h4>
              <CustomRange label="Border contrast" value={s.borderContrast} min={0} max={100} suffix="%" onChange={(v) => ed.updateSettings({ borderContrast: v })} />
              <CustomRange label="Timeline track height" value={s.trackHeight} min={44} max={100} suffix="px" onChange={(v) => ed.updateSettings({ trackHeight: v })} />
              <CustomRange label="Interface text scale" value={s.fontScale} min={0.8} max={1.3} step={0.05} suffix="×" onChange={(v) => ed.updateSettings({ fontScale: v })} />
              <label className="cust-select">
                <span>Waveform style</span>
                <select value={s.waveformStyle} onChange={(e) => ed.updateSettings({ waveformStyle: e.target.value as typeof s.waveformStyle })}>
                  <option value="mirrored">Mirrored · centred</option>
                  <option value="bottom">Bottom · filled from the floor</option>
                  <option value="bars">Bars · segmented</option>
                </select>
              </label>
              <p className="cust-muted">Waveform style updates audio clips in the timeline immediately. Track height also changes how many tracks fit on screen.</p>
            </section>
          )}

          {tab === "export" && (
            <section className="cust-section">
              <h4>Export defaults</h4>
              <label className="cust-select">
                <span>Default resolution</span>
                <select value={s.defaultResolution} onChange={(e) => ed.updateSettings({ defaultResolution: e.target.value as typeof s.defaultResolution })}>
                  <option value="source">Match project</option>
                  <option value="720p">720p · HD</option>
                  <option value="1080p">1080p · Full HD</option>
                  <option value="1440p">1440p · QHD</option>
                  <option value="4k">4K · Ultra HD</option>
                </select>
              </label>
              <label className="cust-select">
                <span>Default frame rate</span>
                <select value={String(s.defaultFps)} onChange={(e) => ed.updateSettings({ defaultFps: Number(e.target.value) as typeof s.defaultFps })}>
                  <option value="24">24 fps</option>
                  <option value="30">30 fps</option>
                  <option value="60">60 fps</option>
                </select>
              </label>
              <CustomRange label="Target video bitrate" value={s.defaultBitrate} min={2} max={50} suffix=" Mbps" onChange={(v) => ed.updateSettings({ defaultBitrate: v })} />
              <p className="cust-muted">The bitrate sets the default quality slider (CRF) in the Export dialog. You can still change it for each export.</p>
              <label className="cust-select">
                <span>File name template</span>
                <input className="cust-input" value={s.fileTemplate} onChange={(e) => ed.updateSettings({ fileTemplate: e.target.value })} placeholder="{project}-{date}" />
              </label>
              <p className="cust-muted">Tokens: <code>{"{project}"}</code> project title, <code>{"{date}"}</code> today as YYYY-MM-DD, <code>{"{time}"}</code> current time. The format extension is added automatically.</p>
            </section>
          )}
        </div>
        <div className="modal-foot">
          <span className="modal-note">Saved automatically in this browser.</span>
          <div className="modal-foot-btns">
            <button className="btn-accent" onClick={onClose} disabled={Boolean(capturing)}>Done</button>
          </div>
        </div>
      </div>
    </div>
  );
}

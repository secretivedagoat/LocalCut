"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { VesperCutLogo } from "@/components/Brand";
import { sourceTimeAt } from "@/lib/keyframes";
import { clamp, uid } from "@/lib/types";
import { eventToCombo, isEditableTarget, normalizeKey } from "@/lib/utils";
import { AirControl } from "./AirControl";
import { AssetBrowser } from "./AssetBrowser";
import { CustomizeModal } from "./CustomizeModal";
import { EditorProvider, useEditor } from "./EditorContext";
import { ExportModal } from "./ExportModal";
import { Inspector } from "./Inspector";
import { PreviewStage } from "./PreviewStage";
import { ShortcutsModal } from "./ShortcutsModal";
import { Timeline } from "./Timeline";

type CustomizeTab = "theme" | "layout" | "shortcuts" | "appearance" | "export";

const LAYOUT_SIZES: Record<string, { left: number; right: number; top: number }> = {
  default: { left: 21, right: 23, top: 56 },
  vertical: { left: 25, right: 25, top: 48 },
  wide: { left: 16, right: 18, top: 64 },
  compact: { left: 16, right: 20, top: 52 },
  minimal: { left: 14, right: 16, top: 60 },
};

function StudioInner() {
  const ed = useEditor();
  const edRef = useRef(ed);
  edRef.current = ed;
  const [safeZones, setSafeZones] = useState(false);
  const [airOpen, setAirOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [customizeTab, setCustomizeTab] = useState<CustomizeTab>("theme");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const modalRef = useRef({ airOpen, exportOpen, customizeOpen, shortcutsOpen });
  modalRef.current = { airOpen, exportOpen, customizeOpen, shortcutsOpen };
  const settingsRef = useRef(ed.settings);
  settingsRef.current = ed.settings;
  const saveTimer = useRef<number | null>(null);

  const openCustomize = useCallback((tab?: string) => {
    const allowed: CustomizeTab[] = ["theme", "layout", "shortcuts", "appearance", "export"];
    setCustomizeTab(tab && (allowed as string[]).includes(tab) ? (tab as CustomizeTab) : "theme");
    setCustomizeOpen(true);
  }, []);

  // Apply theme + accent + type scale to the page so every studio surface follows the settings.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = ed.settings.theme;
    root.style.colorScheme = ed.settings.theme;
  }, [ed.settings.theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--accent", ed.settings.accent);
    root.style.setProperty("--ui-font-scale", String(ed.settings.fontScale));
  }, [ed.settings.accent, ed.settings.fontScale]);

  // Global shortcut handling. Typing in a field or having a dialog open pauses shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const modals = modalRef.current;
      if (modals.airOpen || modals.exportOpen || modals.customizeOpen || modals.shortcutsOpen) return;
      if (isEditableTarget(e.target)) return;
      const combo = normalizeKey(eventToCombo(e));
      const shortcuts = settingsRef.current.shortcuts;
      let action: string | null = null;
      for (const [id, c] of Object.entries(shortcuts)) {
        if (c && normalizeKey(c) === combo) {
          action = id;
          break;
        }
      }
      if (!action) return;
      const cur = edRef.current;
      const fps = cur.project.fps || 30;
      let handled = true;
      switch (action) {
        case "playPause":
          cur.togglePlay();
          break;
        case "stepBack":
          cur.seek(cur.getTime() - 1 / fps);
          break;
        case "stepForward":
          cur.seek(cur.getTime() + 1 / fps);
          break;
        case "split":
          cur.splitAtPlayhead();
          break;
        case "selectTool":
          cur.setTool("select");
          break;
        case "rippleDelete":
          cur.deleteSelected(true);
          break;
        case "snap":
          cur.setSnap(!cur.snap);
          cur.notify(`Snapping ${cur.snap ? "off" : "on"}.`, "info");
          break;
        case "link":
          cur.toggleLink();
          break;
        case "marker": {
          const t = Math.round(cur.getTime() * 100) / 100;
          cur.apply((p) => ({
            ...p,
            markers: [...p.markers, { id: uid("mk"), time: t, label: `Marker ${p.markers.length + 1}`, color: "#f59e0b" }],
          }));
          cur.notify("Marker added at the playhead.", "info");
          break;
        }
        case "fitTimeline":
          cur.requestFit();
          break;
        case "freezeFrame": {
          const clip = cur.selectedClip;
          if (!clip || clip.kind !== "video") {
            cur.notify("Select a video clip to freeze a frame.", "warn");
            break;
          }
          const local = clamp(cur.getTime() - clip.start, 0, clip.duration);
          const asset = cur.assets.find((a) => a.id === clip.assetId);
          const frozen = sourceTimeAt(clip, local, asset?.duration ?? clip.inPoint + clip.duration);
          cur.apply((p) => ({ ...p, clips: p.clips.map((c) => (c.id === clip.id ? { ...c, freezeAt: frozen } : c)) }));
          cur.notify(`Frozen frame set at ${frozen.toFixed(2)}s.`, "ok");
          break;
        }
        case "copy":
          cur.copySelected();
          break;
        case "paste":
          cur.pasteClipboard();
          break;
        case "undo":
          cur.undo();
          break;
        case "redo":
          cur.redo();
          break;
        case "duplicate":
          cur.duplicateSelected();
          break;
        case "deleteSelected":
          cur.deleteSelected(false);
          break;
        case "export":
          setExportOpen(true);
          break;
        case "shortcuts":
          setShortcutsOpen(true);
          break;
        case "airControl":
          setAirOpen(true);
          break;
        default:
          handled = false;
      }
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, []);

  const layout = ed.settings.layout;
  const layoutKey = layout === "custom" ? "custom" : layout;
  const custom = (ed.settings.customLayout as { left?: number; right?: number; top?: number } | undefined) ?? {};
  const base = LAYOUT_SIZES[layout] ?? LAYOUT_SIZES.default;
  const leftSize = layout === "custom" ? clamp(custom.left ?? 21, 12, 40) : base.left;
  const rightSize = layout === "custom" ? clamp(custom.right ?? 23, 12, 40) : base.right;
  const topSize = layout === "custom" ? clamp(custom.top ?? 56, 22, 80) : base.top;
  const centerSize = Math.max(20, 100 - leftSize - rightSize);

  const onHorizontalLayout = useCallback((sizes: number[]) => {
    if (settingsRef.current.layout !== "custom" || sizes.length !== 3) return;
    const left = Math.round(sizes[0] * 10) / 10;
    const right = Math.round(sizes[2] * 10) / 10;
    const prev = (settingsRef.current.customLayout as { top?: number } | undefined) ?? {};
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      edRef.current.updateSettings({ customLayout: { ...prev, left, right } });
    }, 250);
  }, []);

  const onVerticalLayout = useCallback((sizes: number[]) => {
    if (settingsRef.current.layout !== "custom" || sizes.length !== 2) return;
    const top = Math.round(sizes[0] * 10) / 10;
    const prev = (settingsRef.current.customLayout as { left?: number; right?: number } | undefined) ?? {};
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      edRef.current.updateSettings({ customLayout: { ...prev, top } });
    }, 250);
  }, []);

  const styleVars = useMemo(
    () =>
      ({
        "--accent": ed.settings.accent,
        "--ui-font-scale": ed.settings.fontScale,
        "--st-border-contrast": ed.settings.borderContrast,
        "--st-track-height": ed.settings.trackHeight,
      }) as React.CSSProperties,
    [ed.settings.accent, ed.settings.fontScale, ed.settings.borderContrast, ed.settings.trackHeight],
  );

  return (
    <div className="studio" style={styleVars} data-layout={layoutKey}>
      <header className="studio-header">
        <div className="sh-left">
          <Link href="/" className="sh-home" title="Back to VesperCut home" aria-label="VesperCut home">
            <VesperCutLogo size={24} />
          </Link>
          <span className="sh-brand-name">VesperCut</span>
          <span className="sh-crumb">Studio</span>
          <input
            className="sh-title"
            value={ed.project.title}
            onFocus={() => ed.beginGesture()}
            onChange={(e) => ed.live((p) => ({ ...p, title: e.target.value }))}
            aria-label="Project title"
            spellCheck={false}
          />
        </div>
        <div className="sh-right">
          <span className="sh-local" title="Every file, shader, audio node and export runs on this device.">
            <i /> Local · no uploads
          </span>
          <button className="sh-btn sh-icon" onClick={() => ed.undo()} disabled={!ed.canUndo} title="Undo (Ctrl/⌘ Z)" aria-label="Undo">
            ↶
          </button>
          <button className="sh-btn sh-icon" onClick={() => ed.redo()} disabled={!ed.canRedo} title="Redo (Ctrl/⌘ Shift Z)" aria-label="Redo">
            ↷
          </button>
          <button className="sh-btn" onClick={() => void ed.loadDemo()} disabled={Boolean(ed.busy)} title="Build a complete demo project locally, no files needed">
            Load demo
          </button>
          <button className="sh-btn sh-air" onClick={() => setAirOpen(true)} title="Air Control (Ctrl/⌘ K)">
            <span aria-hidden>✦</span> Air Control
          </button>
          <button className="sh-btn" onClick={() => openCustomize("theme")} title="Customize theme, layout, shortcuts and export defaults">
            Customize
          </button>
          <button className="sh-btn sh-icon" onClick={() => setShortcutsOpen(true)} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
            ?
          </button>
          <button className="sh-export" onClick={() => setExportOpen(true)} title="Export your project (Ctrl/⌘ E)">
            Export
          </button>
        </div>
      </header>

      <main className="studio-main">
        <PanelGroup
          key={`h-${layoutKey}`}
          direction="horizontal"
          autoSaveId={`vespercut:panels:h:${layoutKey}`}
          onLayout={onHorizontalLayout}
          className="studio-panelgroup"
        >
          <Panel defaultSize={leftSize} minSize={13} maxSize={42} className="studio-panel">
            <AssetBrowser />
          </Panel>
          <PanelResizeHandle className="rz-handle rz-v" />
          <Panel defaultSize={centerSize} minSize={32} className="studio-panel">
            <PanelGroup
              key={`v-${layoutKey}`}
              direction="vertical"
              autoSaveId={`vespercut:panels:v:${layoutKey}`}
              onLayout={onVerticalLayout}
              className="studio-panelgroup"
            >
              <Panel defaultSize={topSize} minSize={22} maxSize={82} className="studio-panel">
                <PreviewStage safeZones={safeZones} onToggleSafeZones={() => setSafeZones((v) => !v)} />
              </Panel>
              <PanelResizeHandle className="rz-handle rz-h" />
              <Panel defaultSize={100 - topSize} minSize={18} className="studio-panel">
                <Timeline />
              </Panel>
            </PanelGroup>
          </Panel>
          <PanelResizeHandle className="rz-handle rz-v" />
          <Panel defaultSize={rightSize} minSize={15} maxSize={42} className="studio-panel">
            <Inspector />
          </Panel>
        </PanelGroup>
      </main>

      {ed.toasts.length > 0 && (
        <div className="studio-toasts" aria-live="polite">
          {ed.toasts.map((t) => (
            <button key={t.id} className={`studio-toast ${t.tone}`} onClick={() => ed.dismissToast(t.id)} title="Dismiss">
              {t.text}
            </button>
          ))}
        </div>
      )}

      {ed.busy && (
        <div className="studio-busy" role="alert" aria-live="assertive">
          <div className="studio-busy-card">
            <span className="studio-spinner" aria-hidden />
            <strong>{ed.busy.label}</strong>
            <div className="studio-busy-bar">
              <i style={{ width: `${Math.round(clamp(ed.busy.ratio, 0, 1) * 100)}%` }} />
            </div>
            <em>{Math.round(clamp(ed.busy.ratio, 0, 1) * 100)}% · recorded live in this tab, then cached</em>
          </div>
        </div>
      )}

      <AirControl
        open={airOpen}
        onClose={() => setAirOpen(false)}
        onOpenExport={() => setExportOpen(true)}
        onOpenCustomize={(tab) => openCustomize(tab)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onToggleSafeZones={() => setSafeZones((v) => !v)}
      />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <CustomizeModal open={customizeOpen} onClose={() => setCustomizeOpen(false)} initialTab={customizeTab} />
      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        onEdit={() => {
          setShortcutsOpen(false);
          openCustomize("shortcuts");
        }}
      />
    </div>
  );
}

export function EditorShell() {
  return (
    <EditorProvider>
      <StudioInner />
    </EditorProvider>
  );
}

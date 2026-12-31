"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ASPECT_SIZES, type AspectId } from "@/lib/types";
import { useEditor } from "./EditorContext";
import { clamp } from "@/lib/types";

export interface AirControlProps {
  open: boolean;
  onClose: () => void;
  onOpenExport: () => void;
  onOpenCustomize: (tab?: string) => void;
  onOpenShortcuts: () => void;
  onToggleSafeZones: () => void;
}

interface Command {
  id: string;
  group: "Playback" | "Edit" | "Timeline" | "Project" | "Workspace";
  label: string;
  hint?: string;
  keywords?: string;
  run: () => void;
}

export function AirControl({ open, onClose, onOpenExport, onOpenCustomize, onOpenShortcuts, onToggleSafeZones }: AirControlProps) {
  const ed = useEditor();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const pickFiles = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = "video/*,audio/*,image/*";
    input.onchange = () => {
      const files = input.files ? Array.from(input.files) : [];
      if (files.length > 0) void ed.importFiles(files, { autoAdd: true });
    };
    document.body.appendChild(input);
    input.click();
    input.remove();
  };

  const commands = useMemo<Command[]>(() => {
    const fps = ed.project.fps || 30;
    const setAspect = (id: Exclude<AspectId, "custom">) => {
      const size = ASPECT_SIZES[id];
      ed.apply((p) => ({ ...p, aspect: id, width: size.width, height: size.height }));
      ed.notify(`Canvas set to ${id} (${size.width}×${size.height}).`, "ok");
    };
    const theme = ed.settings.theme === "dark" ? "light" : "dark";
    return [
      { id: "play", group: "Playback", label: "Play / Pause", hint: "Space", keywords: "transport start stop", run: () => ed.togglePlay() },
      { id: "step-back", group: "Playback", label: "Step back one frame", keywords: "previous", run: () => ed.seek(ed.getTime() - 1 / fps) },
      { id: "step-forward", group: "Playback", label: "Step forward one frame", keywords: "next", run: () => ed.seek(ed.getTime() + 1 / fps) },
      { id: "start", group: "Playback", label: "Go to start", keywords: "begin", run: () => ed.seek(0) },
      { id: "end", group: "Playback", label: "Go to end", keywords: "finish", run: () => ed.seek(ed.getDuration()) },
      { id: "split", group: "Edit", label: "Split at playhead", hint: "B", keywords: "cut razor", run: () => ed.splitAtPlayhead() },
      { id: "duplicate", group: "Edit", label: "Duplicate selected clips", hint: "Ctrl/⌘ D", run: () => ed.duplicateSelected() },
      { id: "delete", group: "Edit", label: "Delete selected clips", hint: "Delete", run: () => ed.deleteSelected(false) },
      { id: "ripple", group: "Edit", label: "Ripple delete selected clips", hint: "Shift + ⌫", keywords: "close gap", run: () => ed.deleteSelected(true) },
      { id: "copy", group: "Edit", label: "Copy selected clips", hint: "Ctrl/⌘ C", run: () => ed.copySelected() },
      { id: "paste", group: "Edit", label: "Paste clips at playhead", hint: "Ctrl/⌘ V", run: () => ed.pasteClipboard() },
      { id: "link", group: "Edit", label: "Link / unlink selected clips", hint: "Ctrl/⌘ L", run: () => ed.toggleLink() },
      { id: "undo", group: "Edit", label: "Undo", hint: "Ctrl/⌘ Z", run: () => ed.undo() },
      { id: "redo", group: "Edit", label: "Redo", hint: "Ctrl/⌘ Shift Z", run: () => ed.redo() },
      { id: "select-tool", group: "Timeline", label: "Switch to Select tool", hint: "V", run: () => ed.setTool("select") },
      { id: "razor-tool", group: "Timeline", label: "Switch to Razor tool", keywords: "cut", run: () => ed.setTool("razor") },
      { id: "snap", group: "Timeline", label: `Turn snapping ${ed.snap ? "off" : "on"}`, hint: "N", run: () => ed.setSnap(!ed.snap) },
      { id: "marker", group: "Timeline", label: "Add marker at playhead", hint: "M", run: () => addMarker() },
      { id: "fit", group: "Timeline", label: "Fit timeline to window", hint: "Shift Z", run: () => ed.requestFit() },
      { id: "zoom-in", group: "Timeline", label: "Zoom timeline in", run: () => ed.setZoom(ed.zoom * 1.25) },
      { id: "zoom-out", group: "Timeline", label: "Zoom timeline out", run: () => ed.setZoom(ed.zoom / 1.25) },
      { id: "track-video", group: "Timeline", label: "Add video track", run: () => ed.addTrack("video") },
      { id: "track-audio", group: "Timeline", label: "Add audio track", run: () => ed.addTrack("audio") },
      { id: "track-text", group: "Timeline", label: "Add text track", run: () => ed.addTrack("text") },
      { id: "demo", group: "Project", label: "Load demo project", keywords: "sample example tutorial", run: () => void ed.loadDemo() },
      { id: "import", group: "Project", label: "Import media files…", keywords: "open upload video audio image", run: () => pickFiles() },
      { id: "new-text", group: "Project", label: "Add a new text layer at playhead", keywords: "title caption", run: () => ed.addTextClip(null) },
      { id: "aspect-169", group: "Project", label: "Canvas: 16:9 landscape", keywords: "aspect youtube widescreen", run: () => setAspect("16:9") },
      { id: "aspect-916", group: "Project", label: "Canvas: 9:16 vertical", keywords: "aspect shorts reels tiktok", run: () => setAspect("9:16") },
      { id: "aspect-11", group: "Project", label: "Canvas: 1:1 square", keywords: "aspect instagram", run: () => setAspect("1:1") },
      { id: "aspect-45", group: "Project", label: "Canvas: 4:5 portrait", keywords: "aspect feed", run: () => setAspect("4:5") },
      { id: "aspect-219", group: "Project", label: "Canvas: 21:9 cinematic", keywords: "aspect film wide", run: () => setAspect("21:9") },
      { id: "theme", group: "Workspace", label: `Switch to ${theme} theme`, keywords: "dark light appearance", run: () => ed.updateSettings({ theme }) },
      { id: "safe", group: "Workspace", label: "Toggle title-safe guides", keywords: "safe zone overlay", run: () => onToggleSafeZones() },
      { id: "export", group: "Workspace", label: "Open Export dialog", hint: "Ctrl/⌘ E", keywords: "render download mp4", run: () => onOpenExport() },
      { id: "customize", group: "Workspace", label: "Open Customize", keywords: "settings layout theme shortcuts", run: () => onOpenCustomize() },
      { id: "shortcuts", group: "Workspace", label: "Show shortcut reference", hint: "?", keywords: "keyboard help", run: () => onOpenShortcuts() },
    ];
    function addMarker() {
      const t = Math.round(ed.getTime() * 100) / 100;
      ed.apply((p) => ({
        ...p,
        markers: [...p.markers, { id: `mk_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`, time: t, label: `Marker ${p.markers.length + 1}`, color: "#f59e0b" }],
      }));
      ed.notify("Marker added at the playhead.", "info");
    }
  }, [ed, onOpenExport, onOpenCustomize, onOpenShortcuts, onToggleSafeZones]);

  const filtered = useMemo(() => {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return commands;
    return commands.filter((c) => {
      const hay = `${c.label} ${c.group} ${c.keywords ?? ""} ${c.hint ?? ""}`.toLowerCase();
      return tokens.every((tk) => hay.includes(tk));
    });
  }, [commands, query]);

  useEffect(() => {
    setIndex((i) => clamp(i, 0, Math.max(0, filtered.length - 1)));
  }, [filtered]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const el = list.querySelector<HTMLElement>(`[data-cmd-index="${index}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [index]);

  if (!open) return null;

  const execute = (cmd: Command | undefined) => {
    if (!cmd) return;
    onClose();
    // Let the palette close before running so dialogs and file pickers open cleanly.
    window.setTimeout(() => cmd.run(), 20);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(filtered[index]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  let lastGroup = "";
  const rows: React.ReactNode[] = [];
  filtered.forEach((cmd, i) => {
    if (cmd.group !== lastGroup) {
      lastGroup = cmd.group;
      rows.push(
        <div key={`g-${cmd.group}`} className="air-group-label">
          {cmd.group}
        </div>,
      );
    }
    rows.push(
      <button
        key={cmd.id}
        data-cmd-index={i}
        className={`air-item ${i === index ? "active" : ""}`}
        onMouseEnter={() => setIndex(i)}
        onClick={() => execute(cmd)}
      >
        <span className="air-item-label">{cmd.label}</span>
        {cmd.hint && <kbd>{cmd.hint}</kbd>}
      </button>,
    );
  });

  return (
    <div className="modal-backdrop air-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="air-panel" role="dialog" aria-modal="true" aria-label="Air Control command palette">
        <div className="air-input-row">
          <span className="air-spark" aria-hidden>✦</span>
          <input
            ref={inputRef}
            className="air-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="What do you want to do? Try “split”, “export”, “demo”…"
            aria-label="Search commands"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="air-list" ref={listRef} role="listbox" aria-label="Commands">
          {rows.length > 0 ? rows : <div className="air-empty">No commands match “{query}”. Try “split”, “track”, “aspect” or “export”.</div>}
        </div>
        <div className="air-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> run</span>
          <span><kbd>Esc</kbd> close</span>
          <span className="air-brand">Air Control · all local</span>
        </div>
      </div>
    </div>
  );
}

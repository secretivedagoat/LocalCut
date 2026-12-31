export interface ShortcutAction {
  id: string;
  label: string;
  description: string;
  group: "Transport" | "Edit" | "Timeline" | "Interface";
}

export const SHORTCUT_ACTIONS: ShortcutAction[] = [
  { id: "playPause", label: "Play / Pause", description: "Start or stop playback", group: "Transport" },
  { id: "stepBack", label: "Step back", description: "Move the playhead back one frame", group: "Transport" },
  { id: "stepForward", label: "Step forward", description: "Move the playhead forward one frame", group: "Transport" },
  { id: "split", label: "Split at playhead", description: "Cut the selected clips (or every clip under the playhead)", group: "Edit" },
  { id: "selectTool", label: "Select tool", description: "Return to the select tool", group: "Edit" },
  { id: "deleteSelected", label: "Delete selected", description: "Delete selected clips and leave a gap", group: "Edit" },
  { id: "rippleDelete", label: "Ripple delete", description: "Delete selected clips and close the gap", group: "Edit" },
  { id: "duplicate", label: "Duplicate selected", description: "Copy selected clips to the right", group: "Edit" },
  { id: "copy", label: "Copy clips", description: "Copy selected clips to the internal clipboard", group: "Edit" },
  { id: "paste", label: "Paste clips", description: "Paste copied clips at the playhead", group: "Edit" },
  { id: "link", label: "Link clips", description: "Link or unlink selected clips", group: "Edit" },
  { id: "freezeFrame", label: "Freeze frame", description: "Freeze the selected video clip at the playhead", group: "Edit" },
  { id: "undo", label: "Undo", description: "Undo the last change", group: "Edit" },
  { id: "redo", label: "Redo", description: "Redo the last undone change", group: "Edit" },
  { id: "snap", label: "Toggle snapping", description: "Turn clip and playhead snapping on or off", group: "Timeline" },
  { id: "marker", label: "Add marker", description: "Place a marker at the playhead", group: "Timeline" },
  { id: "fitTimeline", label: "Fit timeline", description: "Fit the whole timeline in the window", group: "Timeline" },
  { id: "airControl", label: "Air Control", description: "Open the command palette", group: "Interface" },
  { id: "export", label: "Export", description: "Open the export dialog", group: "Interface" },
  { id: "shortcuts", label: "Shortcut reference", description: "Show the shortcut cheat sheet", group: "Interface" },
];

export const SHORTCUT_GROUPS: ShortcutAction["group"][] = ["Transport", "Edit", "Timeline", "Interface"];

export function prettyCombo(combo: string): string {
  if (!combo) return "Unassigned";
  return combo
    .replace(/Ctrl/g, "Ctrl/⌘")
    .replace(/Backspace/g, "⌫")
    .replace(/ArrowLeft/g, "←")
    .replace(/ArrowRight/g, "→")
    .replace(/ArrowUp/g, "↑")
    .replace(/ArrowDown/g, "↓")
    .replace(/Space/g, "Space");
}

"use client";

import React, { useEffect } from "react";
import { useEditor } from "./EditorContext";
import { SHORTCUT_ACTIONS, SHORTCUT_GROUPS, prettyCombo } from "./shortcuts";

export function ShortcutsModal({ open, onClose, onEdit }: { open: boolean; onClose: () => void; onEdit: () => void }) {
  const ed = useEditor();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card shortcuts-modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="modal-head">
          <div>
            <h3>Keyboard shortcuts</h3>
            <p>Every editing action has a key. Remap any of them in Customize → Shortcuts.</p>
          </div>
          <button className="modal-x" onClick={onClose} aria-label="Close shortcuts">✕</button>
        </div>
        <div className="modal-body shortcuts-grid">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group} className="shortcuts-group">
              <h4>{group}</h4>
              {SHORTCUT_ACTIONS.filter((a) => a.group === group).map((a) => (
                <div key={a.id} className="shortcut-row">
                  <span>
                    <strong>{a.label}</strong>
                    <em>{a.description}</em>
                  </span>
                  <kbd className={ed.settings.shortcuts[a.id] ? "" : "unbound"}>{prettyCombo(ed.settings.shortcuts[a.id] ?? "")}</kbd>
                </div>
              ))}
            </section>
          ))}
        </div>
        <div className="modal-foot">
          <span className="modal-note">Shortcuts pause while you type in a text field.</span>
          <div className="modal-foot-btns">
            <button className="btn-secondary" onClick={onEdit}>Remap shortcuts…</button>
            <button className="btn-accent" onClick={onClose}>Done</button>
          </div>
        </div>
      </div>
    </div>
  );
}

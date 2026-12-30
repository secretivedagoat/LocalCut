"use client";

import {
  DEFAULT_SETTINGS,
  uid,
  type AudioPreset,
  type CustomPresetFile,
  type EffectPreset,
  type FontEntry,
  type MotionPreset,
  type StudioSettings,
  type TextPreset,
  type TransitionPreset,
} from "./types";
import { BUILTIN_FONTS as FONTS } from "./presets";

const SETTINGS_KEY = "vespercut:settings:v1";
const PRESETS_KEY = "vespercut:custom-presets:v1";
const DB_NAME = "vespercut-assets";
const DB_VERSION = 1;
const FONT_STORE = "fonts";
const HANDOFF_STORE = "handoff";

export type PresetKind = "text" | "effect" | "transition" | "motion" | "audio";
export type AnyPreset = TextPreset | EffectPreset | TransitionPreset | MotionPreset | AudioPreset;

export interface CustomPresetCollection {
  text: TextPreset[];
  effect: EffectPreset[];
  transition: TransitionPreset[];
  motion: MotionPreset[];
  audio: AudioPreset[];
}

export const EMPTY_CUSTOM_PRESETS: CustomPresetCollection = {
  text: [],
  effect: [],
  transition: [],
  motion: [],
  audio: [],
};

export const PRESETS_CHANGED_EVENT = "vespercut:presets-changed";
export const SETTINGS_CHANGED_EVENT = "vespercut:settings-changed";
export const FONTS_CHANGED_EVENT = "vespercut:fonts-changed";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function normalizeSettings(raw: Partial<StudioSettings> | null | undefined): StudioSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...(raw ?? {}),
    shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(raw?.shortcuts ?? {}) },
  };
}

export function loadSettings(): StudioSettings {
  if (!isBrowser()) return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    return normalizeSettings(raw ? (JSON.parse(raw) as Partial<StudioSettings>) : null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: StudioSettings): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be full or blocked. The live UI still works for this session.
  }
  window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_EVENT, { detail: settings }));
}

export function loadCustomPresets(): CustomPresetCollection {
  if (!isBrowser()) return { ...EMPTY_CUSTOM_PRESETS };
  try {
    const raw = window.localStorage.getItem(PRESETS_KEY);
    if (!raw) return { ...EMPTY_CUSTOM_PRESETS };
    const parsed = JSON.parse(raw) as Partial<CustomPresetCollection>;
    return {
      text: Array.isArray(parsed.text) ? parsed.text : [],
      effect: Array.isArray(parsed.effect) ? parsed.effect : [],
      transition: Array.isArray(parsed.transition) ? parsed.transition : [],
      motion: Array.isArray(parsed.motion) ? parsed.motion : [],
      audio: Array.isArray(parsed.audio) ? parsed.audio : [],
    };
  } catch {
    return { ...EMPTY_CUSTOM_PRESETS };
  }
}

function writeCustomPresets(collection: CustomPresetCollection): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(PRESETS_KEY, JSON.stringify(collection));
  } catch {
    // Ignore quota errors; the caller still receives the item in memory via the event.
  }
  window.dispatchEvent(new CustomEvent(PRESETS_CHANGED_EVENT));
}

export function saveCustomPreset<K extends PresetKind>(kind: K, item: CustomPresetCollection[K][number]): void {
  const collection = loadCustomPresets();
  const list = collection[kind] as AnyPreset[];
  const entry = { ...(item as AnyPreset), custom: true } as AnyPreset;
  collection[kind] = list.filter((p) => p.id !== entry.id).concat(entry) as never;
  writeCustomPresets(collection);
}

export function deleteCustomPreset(kind: PresetKind, id: string): void {
  const collection = loadCustomPresets();
  collection[kind] = (collection[kind] as AnyPreset[]).filter((p) => p.id !== id) as never;
  writeCustomPresets(collection);
}

export function makeCustomPreset(kind: "text", name: string, item: Omit<TextPreset, "id" | "name" | "custom">): TextPreset;
export function makeCustomPreset(kind: "effect", name: string, item: Omit<EffectPreset, "id" | "name" | "custom">): EffectPreset;
export function makeCustomPreset(kind: "transition", name: string, item: Omit<TransitionPreset, "id" | "name" | "custom">): TransitionPreset;
export function makeCustomPreset(kind: "motion", name: string, item: Omit<MotionPreset, "id" | "name" | "custom">): MotionPreset;
export function makeCustomPreset(kind: "audio", name: string, item: Omit<AudioPreset, "id" | "name" | "custom">): AudioPreset;
export function makeCustomPreset(kind: PresetKind, name: string, item: Record<string, unknown>): AnyPreset;
export function makeCustomPreset(kind: PresetKind, name: string, item: Record<string, unknown>): AnyPreset {
  return { ...(item as object), id: `custom-${kind}-${uid("p")}`, name, custom: true } as AnyPreset;
}

export function exportPresetFile(kind: PresetKind, items: AnyPreset[], packName?: string): CustomPresetFile {
  return {
    vespercutPreset: 1,
    kind,
    name: packName ?? items[0]?.name ?? "VesperCut Preset",
    exportedAt: new Date().toISOString(),
    items,
  };
}

function isPresetKind(value: unknown): value is PresetKind {
  return value === "text" || value === "effect" || value === "transition" || value === "motion" || value === "audio";
}

const REQUIRED_FIELDS: Record<PresetKind, string[]> = {
  text: ["category", "style"],
  effect: ["category", "shader"],
  transition: ["category", "kind"],
  motion: ["category", "kind", "params"],
  audio: ["category", "eq", "compressor"],
};

export interface ImportResult {
  ok: boolean;
  message: string;
  kind?: PresetKind;
  count?: number;
}

/** Parse a `.json` preset or community preset pack and add every valid item to local storage. */
export function importPresetFile(file: File, targetKind?: PresetKind): Promise<ImportResult> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve({ ok: false, message: "Could not read the preset file." });
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<CustomPresetFile> & Record<string, unknown>;
        let kind: PresetKind | undefined = isPresetKind(parsed.kind) ? parsed.kind : targetKind;
        let items: unknown[] = Array.isArray(parsed.items) ? parsed.items : [];
        // A bare preset object is accepted as a single-item pack.
        if (items.length === 0 && parsed.vespercutPreset === undefined) {
          const guessed = targetKind ?? guessKind(parsed);
          if (guessed) {
            kind = guessed;
            items = [parsed];
          }
        }
        if (!kind) return resolve({ ok: false, message: "Unknown preset kind. Expected text, effect, transition, motion or audio." });
        const collection = loadCustomPresets();
        let added = 0;
        for (const raw of items) {
          if (!raw || typeof raw !== "object") continue;
          const source = raw as Record<string, unknown>;
          if (!REQUIRED_FIELDS[kind].every((field) => field in source)) continue;
          const item = makeCustomPreset(kind, String(source.name ?? `${kind} preset`), source);
          const list = collection[kind] as AnyPreset[];
          collection[kind] = list.filter((p) => p.id !== item.id).concat(item) as never;
          added += 1;
        }
        if (added === 0) return resolve({ ok: false, message: `No valid ${kind} presets found in this file.` });
        writeCustomPresets(collection);
        resolve({ ok: true, kind, count: added, message: `Imported ${added} ${kind} preset${added === 1 ? "" : "s"}.` });
      } catch {
        resolve({ ok: false, message: "Invalid JSON preset file." });
      }
    };
    reader.readAsText(file);
  });
}

function guessKind(obj: Record<string, unknown>): PresetKind | undefined {
  if ("style" in obj) return "text";
  if ("shader" in obj) return "effect";
  if ("eq" in obj && "compressor" in obj) return "audio";
  if ("params" in obj && "kind" in obj) return "motion";
  if ("kind" in obj && "duration" in obj) return "transition";
  return undefined;
}

// ---------------------------------------------------------------------------
// Custom font storage (IndexedDB + native FontFace API)
// ---------------------------------------------------------------------------

interface StoredFont {
  id: string;
  name: string;
  category: FontEntry["category"];
  family: string;
  format: string;
  data: ArrayBuffer;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is not available."));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(FONT_STORE)) db.createObjectStore(FONT_STORE, { keyPath: "id" });
      if (!db.objectStoreNames.contains("projects")) db.createObjectStore("projects", { keyPath: "id" });
      if (!db.objectStoreNames.contains("handoff")) db.createObjectStore("handoff", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open local database."));
  });
}

function sanitizeFamily(name: string): string {
  return `LC ${name.replace(/[^a-zA-Z0-9 _-]/g, "").trim().replace(/\s+/g, " ")}`;
}

function formatFromName(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "ttf") return "truetype";
  if (ext === "otf") return "opentype";
  if (ext === "woff2") return "woff2";
  return "woff";
}

export async function registerFontFace(family: string, data: ArrayBuffer, format: string): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  try {
    const face = new FontFace(family, data, { style: "normal", weight: "100 900", display: "swap" });
    // Some browsers accept `format` through the source descriptor only; FontFace handles the buffer natively.
    void format;
    const loaded = await face.load();
    document.fonts.add(loaded);
  } catch {
    // A broken or unsupported font file must not break the editor. Skip it.
  }
}

const FONT_EXT_RE = /\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/;

export async function storeCustomFontFile(file: File, category: FontEntry["category"] = "sans"): Promise<FontEntry | null> {
  if (!FONT_EXT_RE.test(file.name)) return null;
  const data = await file.arrayBuffer();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Custom Font";
  const id = `font-${uid("c")}`;
  const family = sanitizeFamily(baseName);
  const stored: StoredFont = {
    id,
    name: baseName,
    category,
    family,
    format: formatFromName(file.name + (ext ? "" : ".woff")),
    data,
    createdAt: Date.now(),
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FONT_STORE, "readwrite");
      tx.objectStore(FONT_STORE).put(stored);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Font save failed."));
    });
    db.close();
  } catch {
    return null;
  }
  await registerFontFace(family, data, stored.format);
  if (isBrowser()) window.dispatchEvent(new CustomEvent(FONTS_CHANGED_EVENT));
  return { id, name: baseName, category, stack: `'${family}', sans-serif`, custom: true };
}

export async function loadCustomFonts(): Promise<FontEntry[]> {
  try {
    const db = await openDb();
    const stored = await new Promise<StoredFont[]>((resolve, reject) => {
      const tx = db.transaction(FONT_STORE, "readonly");
      const req = tx.objectStore(FONT_STORE).getAll();
      req.onsuccess = () => resolve(req.result as StoredFont[]);
      req.onerror = () => reject(req.error ?? new Error("Could not read fonts."));
    });
    db.close();
    const entries: FontEntry[] = [];
    for (const font of stored) {
      await registerFontFace(font.family, font.data, font.format);
      entries.push({ id: font.id, name: font.name, category: font.category, stack: `'${font.family}', sans-serif`, custom: true });
    }
    return entries;
  } catch {
    return [];
  }
}

export async function deleteCustomFont(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FONT_STORE, "readwrite");
      tx.objectStore(FONT_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Font delete failed."));
    });
    db.close();
  } catch {
    // Ignore; the list refreshes from what is actually stored.
  }
  if (isBrowser()) window.dispatchEvent(new CustomEvent(FONTS_CHANGED_EVENT));
}

export function allFonts(custom: FontEntry[]): FontEntry[] {
  return [...custom, ...(FONTS as FontEntry[])];
}

export function isFontFile(file: File): boolean {
  return FONT_EXT_RE.test(file.name);
}

// ---------------------------------------------------------------------------
// Landing -> editor file handoff (IndexedDB, so dropped files never leave the browser)
// ---------------------------------------------------------------------------

interface HandoffPayload {
  id: string;
  files: File[];
  createdAt: number;
}

export async function storeHandoffFiles(files: File[]): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("handoff", "readwrite");
      tx.objectStore("handoff").put({ id: "pending", files, createdAt: Date.now() } satisfies HandoffPayload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Handoff failed."));
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function takeHandoffFiles(): Promise<File[]> {
  try {
    const db = await openDb();
    const payload = await new Promise<HandoffPayload | undefined>((resolve, reject) => {
      const tx = db.transaction("handoff", "readwrite");
      const store = tx.objectStore("handoff");
      const req = store.get("pending");
      req.onsuccess = () => resolve(req.result as HandoffPayload | undefined);
      req.onerror = () => reject(req.error ?? new Error("Handoff read failed."));
      store.delete("pending");
    });
    db.close();
    return Array.isArray(payload?.files) ? payload!.files : [];
  } catch {
    return [];
  }
}

export { FONTS as BUILTIN_FONT_ENTRIES };

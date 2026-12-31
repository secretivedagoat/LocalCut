/// <reference lib="webworker" />

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL } from "@ffmpeg/util";

/**
 * Local export worker. All encoding runs in this worker through FFmpeg.wasm.
 * It tries the multi-threaded core first (when cross-origin isolation provides SharedArrayBuffer)
 * and falls back to the single-threaded core.
 */

type Incoming =
  | { type: "init"; id: number }
  | { type: "write"; id: number; path: string; data: ArrayBuffer }
  | { type: "exec"; id: number; args: string[]; timeout?: number }
  | { type: "read"; id: number; path: string }
  | { type: "delete"; id: number; path: string };

const CORES = [
  { mode: "multi-thread", base: "https://unpkg.com/@ffmpeg/core-mt@0.12.10/dist/esm", alt: "https://cdn.jsdelivr.net/npm/@ffmpeg/core-mt@0.12.10/dist/esm" },
  { mode: "single-thread", base: "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm", alt: "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm" },
];

let ffmpeg: FFmpeg | null = null;
let loaded = false;
let loadPromise: Promise<string> | null = null;
let logTail: string[] = [];

function post(msg: unknown, transfer?: Transferable[]): void {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer ?? []);
}

async function loadCore(core: (typeof CORES)[number]): Promise<FFmpeg> {
  const instance = new FFmpeg();
  instance.on("log", (event) => {
    if (event && typeof event.message === "string") {
      logTail.push(event.message);
      if (logTail.length > 40) logTail = logTail.slice(-40);
    }
  });
  instance.on("progress", (event) => {
    if (event && typeof event.progress === "number" && Number.isFinite(event.progress)) {
      post({ type: "encprogress", ratio: Math.max(0, Math.min(1, event.progress)) });
    }
  });
  const bases = [core.base, core.alt];
  let lastError: unknown = null;
  for (const base of bases) {
    try {
      const classWorkerURL = new URL("/ffmpeg/worker.js", self.location.origin).href;
      const coreURL = await toBlobURL(`${base}/ffmpeg-core.js`, "text/javascript");
      const wasmURL = await toBlobURL(`${base}/ffmpeg-core.wasm`, "application/wasm");
      const config: Record<string, string> = { classWorkerURL, coreURL, wasmURL };
      if (core.mode === "multi-thread") {
        config.workerURL = await toBlobURL(`${base}/ffmpeg-core.worker.js`, "text/javascript");
      }
      await instance.load(config);
      return instance;
    } catch (err) {
      lastError = err;
      try {
        instance.terminate();
      } catch {
        // ignore
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Could not load the FFmpeg core.");
}

async function ensureLoaded(): Promise<string> {
  if (loaded && ffmpeg) return ffmpegMode;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    let lastError: unknown = null;
    for (const core of CORES) {
      if (core.mode === "multi-thread" && typeof SharedArrayBuffer === "undefined") continue;
      try {
        ffmpeg = await loadCore(core);
        ffmpegMode = core.mode;
        loaded = true;
        return ffmpegMode;
      } catch (err) {
        lastError = err;
      }
    }
    loadPromise = null;
    throw lastError instanceof Error ? lastError : new Error("FFmpeg could not be loaded. Check your network connection and try again.");
  })();
  return loadPromise;
}

let ffmpegMode = "";

self.onmessage = async (event: MessageEvent<Incoming>) => {
  const msg = event.data;
  try {
    if (msg.type === "init") {
      logTail = [];
      const mode = await ensureLoaded();
      post({ type: "ready", id: msg.id, mode });
      return;
    }
    if (msg.type === "write") {
      if (!ffmpeg) throw new Error("FFmpeg is not loaded yet.");
      await ffmpeg.writeFile(msg.path, new Uint8Array(msg.data));
      post({ type: "ack", id: msg.id });
      return;
    }
    if (msg.type === "exec") {
      if (!ffmpeg) throw new Error("FFmpeg is not loaded yet.");
      logTail = [];
      const code = await ffmpeg.exec(msg.args, msg.timeout ?? undefined);
      post({ type: "done", id: msg.id, code, logs: logTail.slice(-14).join("\n") });
      return;
    }
    if (msg.type === "read") {
      if (!ffmpeg) throw new Error("FFmpeg is not loaded yet.");
      const data = await ffmpeg.readFile(msg.path);
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data as unknown as ArrayBuffer);
      const copy = bytes.slice().buffer;
      post({ type: "file", id: msg.id, data: copy }, [copy]);
      return;
    }
    if (msg.type === "delete") {
      if (!ffmpeg) throw new Error("FFmpeg is not loaded yet.");
      try {
        await ffmpeg.deleteFile(msg.path);
      } catch {
        // A missing temporary file is fine.
      }
      post({ type: "ack", id: msg.id });
      return;
    }
  } catch (err) {
    post({ type: "error", id: msg.id, message: err instanceof Error ? err.message : String(err) });
  }
};

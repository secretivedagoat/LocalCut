"use client";

import { uid, type MediaAsset, type MediaKind } from "./types";

const VIDEO_EXT = /\.(mp4|webm|mov|mkv|m4v|ogv)$/i;
const AUDIO_EXT = /\.(mp3|wav|ogg|flac|m4a|aac|opus)$/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|avif|bmp)$/i;

export function detectMediaKind(file: File): MediaKind | null {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  if (type.startsWith("video/") || VIDEO_EXT.test(name)) return "video";
  if (type.startsWith("audio/") || AUDIO_EXT.test(name)) return "audio";
  if (type.startsWith("image/") || IMAGE_EXT.test(name)) return "image";
  return null;
}

function loadMediaElement(url: string, kind: "video" | "audio"): Promise<HTMLVideoElement | HTMLAudioElement> {
  return new Promise((resolve, reject) => {
    const el = kind === "video" ? document.createElement("video") : document.createElement("audio");
    el.preload = "metadata";
    el.muted = true;
    (el as HTMLVideoElement).playsInline = true;
    const timer = window.setTimeout(() => reject(new Error("Timed out while reading media metadata.")), 20000);
    el.onloadedmetadata = () => {
      window.clearTimeout(timer);
      resolve(el);
    };
    el.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("This browser cannot decode the file. Try MP4 (H.264), WebM, MP3, WAV, OGG or FLAC."));
    };
    el.src = url;
  });
}

export async function createAssetFromFile(file: File): Promise<MediaAsset> {
  const kind = detectMediaKind(file);
  if (!kind) throw new Error(`Unsupported file type: ${file.name}`);
  const url = URL.createObjectURL(file);
  if (kind === "image") {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Could not load image: ${file.name}`));
      img.src = url;
    });
    return {
      id: uid("asset"), name: file.name, kind, mime: file.type || "image/*", size: file.size,
      duration: 5, width: img.naturalWidth || 1920, height: img.naturalHeight || 1080, url,
      hasAudio: false, origin: "file", createdAt: Date.now(),
    };
  }
  let el: HTMLVideoElement | HTMLAudioElement;
  try {
    el = await loadMediaElement(url, kind);
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
  const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 10;
  const width = kind === "video" ? (el as HTMLVideoElement).videoWidth || 1280 : 0;
  const height = kind === "video" ? (el as HTMLVideoElement).videoHeight || 720 : 0;
  return {
    id: uid("asset"), name: file.name, kind, mime: file.type || (kind === "video" ? "video/mp4" : "audio/mpeg"), size: file.size,
    duration, width, height, url, hasAudio: true, origin: "file", createdAt: Date.now(),
  };
}

export async function createAssetFromBlob(blob: Blob, name: string, kind: MediaKind, origin: MediaAsset["origin"] = "generated"): Promise<MediaAsset> {
  const file = new File([blob], name, { type: blob.type || (kind === "audio" ? "audio/wav" : kind === "video" ? "video/webm" : "image/png") });
  const asset = await createAssetFromFile(file);
  return { ...asset, origin, name };
}

/** Render a strip of film thumbnails (data URLs) for a video or image asset. */
export async function generateFilmstrip(asset: MediaAsset, count = 8): Promise<string[]> {
  const canvas = document.createElement("canvas");
  const thumbW = 176;
  const thumbH = 99;
  canvas.width = thumbW;
  canvas.height = thumbH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  if (asset.kind === "image") {
    try {
      const img = new Image();
      img.src = asset.url;
      await img.decode();
      const ratio = Math.max(thumbW / img.naturalWidth, thumbH / img.naturalHeight);
      const dw = img.naturalWidth * ratio;
      const dh = img.naturalHeight * ratio;
      ctx.drawImage(img, (thumbW - dw) / 2, (thumbH - dh) / 2, dw, dh);
      return [canvas.toDataURL("image/jpeg", 0.72)];
    } catch {
      return [];
    }
  }
  if (asset.kind !== "video") return [];
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = asset.url;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("timeout")), 15000);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("video error"));
      };
    });
    const out: string[] = [];
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : asset.duration;
    for (let i = 0; i < count; i++) {
      const t = dur * ((i + 0.5) / count);
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        video.onseeked = finish;
        window.setTimeout(finish, 1200);
        try {
          video.currentTime = Math.min(dur - 0.03, Math.max(0, t));
        } catch {
          finish();
        }
      });
      const ratio = Math.max(thumbW / (video.videoWidth || 16), thumbH / (video.videoHeight || 9));
      const dw = (video.videoWidth || 16) * ratio;
      const dh = (video.videoHeight || 9) * ratio;
      ctx.drawImage(video, (thumbW - dw) / 2, (thumbH - dh) / 2, dw, dh);
      out.push(canvas.toDataURL("image/jpeg", 0.7));
    }
    return out;
  } catch {
    return [];
  }
}

export function kindBadge(asset: MediaAsset): string {
  if (asset.kind === "image") return `${asset.width}×${asset.height}`;
  if (asset.kind === "audio") return `${asset.duration.toFixed(1)}s · ${asset.mime.split("/")[1]?.toUpperCase() ?? "AUDIO"}`;
  return `${asset.width}×${asset.height} · ${asset.mime.split("/")[1]?.split(";")[0].toUpperCase() ?? "VIDEO"}`;
}

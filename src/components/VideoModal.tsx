"use client";

import { useEffect, useState } from "react";

interface VideoModalProps {
  open: boolean;
  onClose: () => void;
}

/** YouTube walkthrough modal. Reads the video ID from NEXT_PUBLIC_YOUTUBE_WALKTHROUGH_ID. */
export function VideoModal({ open, onClose }: VideoModalProps) {
  const videoId = (process.env.NEXT_PUBLIC_YOUTUBE_WALKTHROUGH_ID ?? "").trim();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoaded(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const isValidId = /^[A-Za-z0-9_-]{6,20}$/.test(videoId);

  return (
    <div
      className="modal-backdrop video-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="VesperCut walkthrough"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="video-modal">
        <div className="video-modal-head">
          <div>
            <span className="eyebrow">60-second tour</span>
            <h2>See VesperCut in motion</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close walkthrough">✕</button>
        </div>
        <div className="video-frame">
          {isValidId ? (
            <>
              {!loaded && <div className="video-loading">Loading walkthrough…</div>}
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
                title="VesperCut walkthrough"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                onLoad={() => setLoaded(true)}
              />
            </>
          ) : (
            <div className="video-placeholder">
              <div className="video-placeholder-icon">▶</div>
              <h3>Walkthrough video not configured</h3>
              <p>
                Set <code>NEXT_PUBLIC_YOUTUBE_WALKTHROUGH_ID</code> in your environment to embed the 60-second VesperCut tour here. Everything in the studio works without it.
              </p>
              <a className="pill-btn dark" href="/editor?demo=1">Open Studio and load the demo →</a>
            </div>
          )}
        </div>
        <p className="video-modal-note">Zero uploads. Every file you edit stays on this device.</p>
      </div>
    </div>
  );
}

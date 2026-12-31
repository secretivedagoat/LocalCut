"use client";

import dynamic from "next/dynamic";

// The Studio is a fully client-side workspace (WebGL2, Web Audio, Canvas, workers), so it is loaded only in the browser.
const EditorShell = dynamic(() => import("@/components/studio/EditorShell").then((m) => m.EditorShell), {
  ssr: false,
  loading: () => (
    <div className="studio-loading">
      <span className="studio-spinner" aria-hidden />
      <strong>Opening VesperCut Studio…</strong>
      <em>Preparing the WebGL2 compositor and local workspace.</em>
    </div>
  ),
});

export default function EditorPage() {
  return <EditorShell />;
}

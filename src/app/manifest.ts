import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VesperCut",
    short_name: "VesperCut",
    description:
      "VesperCut is a zero-upload, browser-native video editor and audio workstation with WebGL2 compositing, Web Audio DSP, and local FFmpeg export.",
    start_url: "/editor",
    display: "standalone",
    background_color: "#09090B",
    theme_color: "#09090B",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}

import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VesperCut — Create, Edit, Express. All in your browser.",
  description:
    "VesperCut is an open-source, zero-upload video editor and audio workstation. WebGL2 compositing, Web Audio DSP, multi-track timeline, and local FFmpeg export.",
  applicationName: "VesperCut",
  icons: { icon: "/icon.svg" },
  keywords: ["video editor", "audio editor", "browser", "WebGL", "Web Audio", "open source", "zero upload"],
  openGraph: {
    title: "VesperCut — Create, Edit, Express.",
    description: "A powerful, zero-upload video & audio editor built for creators, dreamers, and storytellers.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#09090B",
};

const themeInit = `(function(){try{var t=localStorage.getItem('vespercut:landing-theme');if(!t){var s=JSON.parse(localStorage.getItem('vespercut:settings:v1')||'null');t=s&&s.theme;}if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

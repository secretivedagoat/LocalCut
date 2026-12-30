# VesperCut

**Create, Edit, Express. All in your browser.**

VesperCut is an open-source, zero-upload video editor and audio workstation built with Next.js 15, TypeScript, WebGL2, the Web Audio API, and FFmpeg WebAssembly. Media files stay on your device: nothing is uploaded to a server.

> VesperCut is under active development. The landing page, preset libraries, WebGL2 compositor foundations, Web Audio graph, and timeline data model are in place. Studio panels and export wiring are being completed.

## Highlights

- **Editorial landing page** with light and dark themes, responsive layout, and a tilted Studio preview.
- **WebGL2 compositor** with color grading, chroma key, blend modes, transitions, and 40+ GLSL effects.
- **Web Audio DSP** with a 3-band EQ, compressor, noise gate, fades, stereo pan, reverb, and loudness metering.
- **Multi-track timeline model** for video, audio, image, and text layers, with keyframes, speed ramps, and markers.
- **Creative libraries**: 40+ text templates, 40+ transitions, 40+ effects, 40+ camera shakes/flashes/motion curves, 40+ audio chains, and 35+ fonts.
- **Local persistence** with IndexedDB for custom fonts and file handoff, plus `localStorage` for custom presets and studio settings.
- **Dedicated branding** through the `<VesperCutLogo />` four-point star mark and geometric wordmark.

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Video preview | WebGL2 GLSL shaders |
| Audio | Web Audio API, `OfflineAudioContext` |
| Timeline | HTML5 Canvas 2D with `Float32Array` peak caches |
| Export | `@ffmpeg/ffmpeg` (WebAssembly) |
| Layout | `react-resizable-panels` |

## Local setup

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_YOUTUBE_WALKTHROUGH_ID` | No | YouTube video ID for the walkthrough modal. If empty, the modal shows setup instructions. |

## Scripts

```bash
npm run dev        # Start the development server
npm run build      # Production build
npm run start      # Serve the production build
npm run typecheck  # TypeScript check without emitting files
npm run lint       # ESLint
```

## Deploying to Vercel

1. Push the repository to GitHub.
2. Import the repository at [vercel.com/new](https://vercel.com/new).
3. Keep the default Next.js build settings (`npm run build`).
4. Add `NEXT_PUBLIC_YOUTUBE_WALKTHROUGH_ID` in Project Settings → Environment Variables if you have a walkthrough video.
5. Deploy.

`next.config.ts` sets `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on every route so SharedArrayBuffer-based FFmpeg builds can run. When a browser or host does not allow that isolation, the exporter falls back to the single-threaded FFmpeg core.

## Browser support

Use a current Chromium, Firefox, or Safari release with WebGL2, Web Audio, `MediaRecorder`, and IndexedDB support. Codec support for imported video and audio files depends on the browser.

## Privacy

VesperCut does not upload media. Files are read locally, decoded in the browser, and exported on the same device. Only the public walkthrough embed can contact YouTube, and only after you open it.

## Walkthrough

A 60-second walkthrough video placeholder is reserved for `NEXT_PUBLIC_YOUTUBE_WALKTHROUGH_ID`. Add your YouTube video ID to enable it.

## Contributing

Contributions are welcome. Open an issue to discuss a change, then send a focused pull request.

## License

[MIT](./LICENSE) © VesperCut contributors.

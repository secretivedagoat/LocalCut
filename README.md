# VesperCut

**Create, Edit, Express. All in your browser.**

VesperCut is an open-source, zero-upload video editor and audio workstation built with Next.js 15, TypeScript, WebGL2, the Web Audio API, and FFmpeg WebAssembly. Media files stay on your device: nothing is uploaded to a server.

## Highlights

- **Editorial landing page** with light and dark themes, responsive layout, a tilted Studio preview with drag-and-drop file handoff, and a walkthrough video modal.
- **Full Studio at `/editor`**: tabbed media library (Media, Audio, Text, Effects, Transitions, Motion), WebGL2 program monitor with on-canvas move/scale/rotate gizmo, a five-tab inspector, and a multi-track Canvas timeline with filmstrips, waveforms, keyframes, transitions, markers, and master meters.
- **WebGL2 compositor** with color grading, chroma key, blend modes, picture-in-picture, cross-track transitions, and 40+ GLSL effects.
- **Web Audio DSP** with a 3-band EQ, compressor, noise gate, fades, stereo pan, reverb, gain, and live metering, plus a built-in SFX synthesizer and microphone recorder.
- **Multi-track timeline** for video, audio, image, and text layers, with keyframes, speed controls, ripple delete, razor split, linked clips, snap, and markers.
- **Creative libraries**: 40 text templates, 40 transitions, 40 effects, 40 motion presets (shakes, flashes, motion curves), 40 audio chains, and 42 fonts. Import and export custom `.json` presets and install custom fonts locally.
- **Customize modal**: themes, layout presets with draggable docking, remappable keyboard shortcuts with conflict handling, and export defaults, all saved locally.
- **Local export** to MP4, WebM, MOV, GIF, WAV, and MP3 through FFmpeg.wasm in a dedicated worker. A multi-thread core is used when the page is cross-origin isolated; otherwise the single-thread core runs.
- **Local persistence** with IndexedDB for custom fonts and file handoff, plus `localStorage` for custom presets and studio settings.
- **Dedicated branding** through the `<VesperCutLogo />` four-point star mark and geometric wordmark.

## Using the Studio

1. Open `/editor`.
2. Click **Load demo** for a ready-made 9-second project, or drop your own media into the Media tab.
3. Edit on the timeline: drag clips to move them, drag clip edges to trim, press `B` for the razorsplit tool, and use the inspector on the right for Transform, Effects, Speed, Audio, and Text.
4. Press **Export** to render your project locally. The first export downloads the FFmpeg engine (about 30 MB per core) into the browser cache; later exports start instantly.

Open **Customize** to change the accent color, switch layout presets, remap shortcuts, or change export defaults. Press `?` for the full shortcut list, or `Ctrl/⌘ K` for Air Control quick actions.

The Studio opens in dark mode by default; the landing page opens in light mode and remembers its own theme choice.

## Project structure

```
src/
  app/                 Next.js App Router pages, metadata, global CSS, Studio CSS
  components/
    landing/           Marketing page sections and walkthrough modal
    studio/            Editor shell, preview, timeline, library, inspector, modals
  lib/
    presets/           Text, transition, effect, motion, audio, and font libraries
    renderer.ts        WebGL2 compositor
    glsl.ts            GLSL ES 3.00 shaders
    audio.ts           Mixdown graph, WAV encoding, loudness helpers
    export.ts          Frame renderer and FFmpeg worker client
    demo.ts            Procedural demo project generator
  workers/             Export worker
public/ffmpeg/         FFmpeg class-worker files served from the same origin
```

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

Contributions are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) and the [Code of Conduct](./CODE_OF_CONDUCT.md), open an issue to discuss a change, then send a focused pull request. CI runs typecheck, lint, and the production build on every pull request.

## License

[MIT](./LICENSE) © VesperCut contributors.

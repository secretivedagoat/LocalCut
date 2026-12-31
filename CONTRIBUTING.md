# Contributing to VesperCut

Thanks for your interest in VesperCut. Contributions of code, presets, documentation, and bug reports are welcome.

## Ground rules

- Media files must stay on the user's device. Do not add server uploads, telemetry that sends media, or remote processing of user files.
- Do not add placeholder UI. If a control is visible, it must work.
- Keep the interface accessible: every icon button needs an accessible name, and keyboard shortcuts must not conflict.

## Development workflow

1. Fork the repository and create a branch from `main` (or `develop` when it exists):

   ```bash
   git checkout -b feat/short-description
   ```

2. Install dependencies and start the dev server:

   ```bash
   npm install
   cp .env.example .env.local
   npm run dev
   ```

3. Make a focused change. Follow the existing TypeScript and CSS conventions.
4. Run the checks before you open a pull request:

   ```bash
   npm run typecheck
   npm run lint
   npm run build
   ```

5. Test the changed behavior in a Chromium-based browser at `/editor`. The Studio uses WebGL2, Web Audio, and `SharedArrayBuffer` (via COOP/COEP headers), so a production build (`npm run build && npm run start`) is the most accurate check.

## Where things live

| Area | Path |
| --- | --- |
| Landing page | `src/app/page.tsx`, `src/components/landing/` |
| Studio shell and panels | `src/components/studio/` |
| Studio styles | `src/app/studio.css` |
| WebGL2 compositor and shaders | `src/lib/renderer.ts`, `src/lib/glsl.ts` |
| Timeline operations | `src/components/studio/ops.ts` |
| Web Audio helpers | `src/lib/audio.ts` |
| Preset libraries | `src/lib/presets/` |
| Export pipeline and worker | `src/lib/export.ts`, `src/workers/export.worker.ts` |
| FFmpeg class worker assets | `public/ffmpeg/` |

## Adding presets

Preset libraries in `src/lib/presets/` are plain typed arrays. To add a preset:

- **Text**: add a row to the matching name list in `src/lib/presets/fonts.ts` and a style entry in `buildTextPresets`.
- **Effects**: add a shader key to `EFFECT_SHADER_INDEX` and a branch in `applyFx` in `src/lib/glsl.ts`, then add the preset to a category list in `src/lib/presets/visual.ts`.
- **Transitions and motion**: add the definition in `src/lib/presets/visual.ts` or `src/lib/presets/motion.ts`.
- **Audio**: add a chain in `src/lib/presets/audio.ts`.

Keep the categories at 40 or more presets and make sure new presets render correctly in both the preview and an export.

## Commit messages

Use short imperative subjects, for example `Add VHS transition`, `Fix timeline fit on narrow panels`. Add a body when the reason for the change is not obvious.

## Reporting bugs

Open an issue with the bug report template. Include your browser and version, the steps to reproduce, and any console errors. Do not attach private media; describe the file and a small synthetic reproduction instead.

## Code of conduct

By participating you agree to follow the [Code of Conduct](./CODE_OF_CONDUCT.md).

## License

By contributing you agree that your contributions are licensed under the MIT License.

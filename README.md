# 3d cutout

Kris's local image-to-3D cutaway studio. The dashboard keeps the white, mint and green look of the original Cutaway renders and uses the same Three.js geometry and film choreography.

## Open the studio

Double-click **Start Studio.bat**, or run `npm start` in this folder. The dashboard opens at <http://127.0.0.1:8767>. It runs on this PC and binds only to loopback.

First-time setup: install Node.js 20 or newer and FFmpeg, then run **Setup.bat**. Sign in to the existing Codex CLI if you want to create new models. The launcher prefers the installed NVM Node runtime when available; it does not change global Node settings.

## Look around the model

- Move the mouse over the model for gentle camera parallax.
- Drag to orbit. Hold Ctrl or ⌘ and scroll to zoom (or click the model first). On a touch screen, drag with one finger or pinch with two.
- Click visible geometry to inspect and separate its assembly, or use the named part buttons.
- Choose **Teardown** for the full exploded model, **Auto play** for the cutaway sequence, or **Reset view** to return to the assembled view.
- Inside the 3D view, arrow keys rotate, `+` and `-` zoom, and `Home` resets the camera. `Escape` resets the view.

Hover motion is suppressed when the system requests reduced motion. Camera controls are disabled entirely in still/video capture, so browsing the model cannot change an export.

## Make a cutaway

Use **Try a sample** to select a bundled reference or **Image prompt** to copy a template for your image generator. See [USE_CASES.md](USE_CASES.md) for examples and classroom ideas.

1. Drop or choose a JPG, PNG or WebP image, up to 30 MB.
2. Choose landscape or portrait, a 10-second film or both cuts, and one or two modelling passes.
3. Click **Build preview**. This sends the chosen image to your signed-in Codex CLI and uses your account's quota. Selecting a file alone makes no provider call.
4. Compare the resulting still with the reference. The interactive 3D model is available before rendering.
5. Click **Approve still & render** to export locally. Download the films from the dashboard or find them in the run folder.

The default video output is 1080p at 60 fps with sound. Both cuts means a 21.2-second film plus a 10-second short. The app processes one job at a time and preserves saved scenes across restarts. Keep the PC awake while building or rendering.

The included Pelagia J4 model runs without a Codex request. A single reference cannot establish unseen internals; review the generated geometry before approving a film.

## Files

| Location | Purpose |
| --- | --- |
| `index.html`, `dashboard.mjs` | Dashboard layout and interactions |
| `server.mjs` | Local file handling, scene library and job queue |
| `src/scene.mjs`, `src/view-controls.mjs` | 3D scene and mouse, touch and keyboard input |
| `pipeline.mjs` | Codex modelling, still review and film export |
| `examples/jellyfish.json` | Bundled model source |
| `runs/<scene>/` | References, models, stills, interactive pages and finished films |
| `.local/` | Generated demo, transient uploads, job state and server logs |

`runs/`, `.local/`, `node_modules/`, credentials and generated videos are ignored by Git. Your copied car draft remains local; it currently has invalid mesh values and the dashboard marks it as needing a rebuild. No provider retry is automatic.

Use `CUTOUT_PORT` to choose another local port. `CHROMIUM`, `FFMPEG` and `CUTAWAY_CODEX` can point to custom executables. The original drag-and-drop **Run Cutaway.bat** launcher is still available.

## Checks

Run `npm test`. Browser checks cover camera parallax, orbit, zoom bounds, raycast part picking, keyboard input, responsive layout, reduced motion, capture-camera isolation, local file access and an offline demo preview through the job queue. They do not submit a Codex generation.

## Credits

The project began with [Nyxera’s original Cutaway post on X](https://x.com/Nyxera0x/status/2118689860437315679). See [the project reference notes](USE_CASES.md#original-project-reference) for the source and original discussion.

The studio renderer, layout and original film choreography come from [Nyxera0x/cutaway](https://github.com/Nyxera0x/cutaway), commit `5d8f1c6efe0ed65a8fc7647a7a2a3ee9fbb4d20a`. Copyright Nyxera0x and whaleyxbt, MIT. Preserve `src/studio/LICENSE`, `INTER-LICENSE.txt` and `THREE-LICENSE.txt` with the studio assets.

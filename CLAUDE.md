# 3d cutout

@AGENTS.md

This is a local Windows studio that turns a reference image into an interactive Three.js cutaway, a review still, and an optional MP4. Start Claude Code from `D:\Dev Files\3d cutout`. Read `README.md` for the operator workflow and `package.json` for the current dependencies and scripts.

For the original visual reference, see [the source links in USE_CASES.md](USE_CASES.md#original-project-reference).

## Run and verify

Use Node.js 20 or newer, FFmpeg, and Playwright Chromium. From PowerShell in the repo root:

```powershell
npm.cmd ci
npx.cmd --no-install playwright install chromium
node server.mjs
```

Install dependencies or Chromium only when missing. `Start Studio.bat` or `npm.cmd start` also opens the dashboard. The default address is `http://127.0.0.1:8767`. Set `CUTOUT_PORT` for a separate local instance and check `/api/health` to confirm which server is running.

Use the built-in **Pelagia J4** model for an offline smoke check. Verify hover parallax, drag rotation, wheel zoom, mesh picking, teardown, and reset in the browser when changing the viewer. Run `npm.cmd test` for viewer, dashboard, or pipeline changes. The suite uses local port `8768` and builds a demo still through the job queue without calling Codex. For a standalone preview through the original CLI, run `node pipeline.mjs --demo --preview --dashboard`.

## Where to make changes

| Area | Files and responsibilities |
| --- | --- |
| Dashboard | `index.html` holds the layout and styles. `dashboard.mjs` manages image selection, the viewer iframe, the scene library, job progress, and still approval. |
| Reference gallery | `reference-samples.mjs` defines the samples and prompt template. The bundled images are in `examples/samples/`, and `reference-tools.mjs` connects the gallery and copy button. |
| Local server | `server.mjs` serves the dashboard and allowed artifacts, manages the job queue, and starts `pipeline.mjs`. Keep the loopback bind, route allowlist, and checks on write requests. |
| Interactive 3D | `src/view-controls.mjs` handles mouse, touch, and keyboard input. `src/scene.mjs` applies camera changes, picks real meshes, and separates assemblies. `src/body.mjs` builds geometry. |
| Model format | `src/spec.mjs` validates model JSON. Keep schema edits aligned with `prompts/build.txt`, `prompts/review.txt`, and existing saved scenes. |
| Render | `src/export.mjs` bundles the viewer and uses Playwright and FFmpeg for stills and films. `src/timeline.mjs` sets the film beats. `src/studio/` contains the inherited studio look and lighting. |

## Preserve the user workflow

- Keep the approved mint, white, and green style. The interactive iframe uses `?viewer=1`. Export pages use capture mode, which must stay independent of camera input. Keep `window.cutaway` and the `cutaway:selection` event in sync with the dashboard if you change that interface.
- **Build preview** is the explicit action that sends the reference through the signed-in Codex CLI and uses account quota. Keep the still review and separate **Approve still & render** action. Claude Code is the editor for this handoff. The app's model provider remains the existing Codex CLI.
- Edit source files rather than generated HTML. Keep user references, logs, and films in ignored `runs/` and `.local/` folders. Preserve saved runs when debugging.
- The copied Immortal Car draft fails mesh validation. Use Pelagia J4 to verify the pipeline. If asked to recover the car, inspect the saved model and its validation error before starting another provider request.

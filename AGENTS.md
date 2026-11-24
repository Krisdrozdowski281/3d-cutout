# 3d cutout

This is Kris's local Cutaway workspace. Preserve the approved white, mint and green dashboard and the existing Three.js studio.

- Keep image modelling on the existing signed-in Codex CLI. Do not submit a model-generation request just to test the UI.
- Keep still review and explicit render approval. No automatic provider calls or uploads on file selection.
- Generated media, references, logs and runtime state belong in ignored `runs/` and `.local/` directories.
- Bind the dashboard to loopback only. Never serve Git data, credentials or arbitrary filesystem paths.
- Interactive camera controls must never affect deterministic video/still capture.
- RAG is opt-in. Do not scan, index or refresh this project without a relevant request.
- Use existing global Codex hooks; do not duplicate them here or change model/security settings.

Commands: `npm ci`, `npm start`, `npm test`.

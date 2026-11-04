# Aperture in Hole OS

Aperture is published at https://hole-os-armonon.netlify.app/aperture/ and available from Hole’s App Drawer. The original desktop remains at `/`. Release receipts are in `docs/evidence/aperture-production.json` and `aperture-final-preview.json`.

## Source and build

Recovered the user-owned Aperture Experiment source at `dd8d31cfe14e8fa1c0359bc7a0cab79300b52ab8`, then compared it against `HoleOS_Aperture_Integration_Kit_v1.zip`. ZIP integrity passed; the prototype source matched. The kit’s nine core tests are retained, with their loader adapted for the modular built output.

Edit `src/aperture-os.html`, `aperture-os.css`, `aperture-model.js`, `aperture-ui.js` and `aperture-files.js`. `npm run build` creates `/aperture/index.html` and `/aperture/assets/`. The namespaced optional `uco-bridge.js` is retained but not loaded because this repository has no matching companion server. Local AI shows an unavailable explanation. No paid API, autonomous external action or multiplayer is implemented.

Aperture world state uses `hole-os-aperture-v1` in localStorage, separate from the desktop. To transfer an existing world from the old hosted preview, export its workspace JSON and import it in the new deployment. Full-workspace JSON retains linked-file references but does not include file bytes. Offer packs omit local file references and reject injected references during import. Keep Aperture JSON and the full Hole file backup when backing up both worlds and files.

## Connected file workflow

Use **Hole files** in Aperture’s Field panel to select a text/Markdown file or create one. A Seed keeps only `{schema, assetId, versionId, previousVersionId?}`; bytes remain in the existing Hole Core on the same origin. Files up to 256 KB can be opened, edited and restored.

Saving retains asset/project identity and creates an immutable version with parent lineage and Aperture provenance, then updates the active Branch’s reference and local Trace. Other Branches retain pinned versions. Stale writes fail without overwriting newer content; **Open latest version** permits deliberate rebinding. The original Files app and History can read the real results.

Aperture Undo/Redo changes world state only. **Restore previous file version** writes prior content as another version; it retains the full file history. Unsaved editor text warns on close/reload but is not automatically checkpointed as a durable draft. World storage and file storage have separate acknowledgements: if world storage fails after a file commit, the file remains available in Hole Files.

## Offline delivery and updates

The service worker routes cached `/aperture/`, `/aperture` and `/aperture/index.html` to the Aperture document, keeping desktop navigation separate. Release-pinned asset caches prevent mixing builds. Both desktop and Aperture participate in saved-work update checks; open dialogs or a failed world save block activation. Returning users may need to select **Update** in Hole to activate this release. Their saved desktop work is preserved.

## Verification and scope

`npm run build` succeeds; all **710 tests** pass, including all nine supplied core tests. Added checks cover file round trips, reference persistence, provenance, project membership, immutable originals, conflict refusal, storage failure, invalid UTF-8/type/size, Trash and cross-asset restore rejection, scoped Offer privacy, offline route selection and refusal to update an unsaved world.

Hosted browser checks verified file creation/linking, editing, reload persistence, restoration, the actual original Files preview, JSON export/import and a 390×844 mobile Inspector/file editor. Existing desktop windows remained intact. Final preview and production response bytes were compared to the local build for 13 critical paths. Screenshots record the file workflow and mobile layout. Physical iPhone Safari and a separate Chromium browser were not tested; UI checks used the Codex in-app browser.

The release merges the remote branch’s seven existing Hole fixes. Source remains on `codex/hole-os-overhaul`; no merge into `main` was performed. Media-studio editing, account sync, full world integration into Hole backups, durable editor drafts, local AI and multiplayer remain outside this release.

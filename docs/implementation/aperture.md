# Aperture integration

Recovered from the user-owned Hole OS — Aperture Experiment source repository at commit `dd8d31cfe14e8fa1c0359bc7a0cab79300b52ab8` on 4 November 2026. The hosted experiment is unchanged.

The retained interface lives in `src/aperture-os.html`, with `aperture-ui.js`, `aperture-model.js` and `aperture-os.css`. The existing build emits `/aperture/index.html` and namespaced `/aperture/assets/` files, and includes them in the offline cache manifest. App Drawer/search opens a launch window with an Enter Aperture link; the world opens in its own tab and the hole identity returns to the original desktop.

Workspace data uses only `hole-os-aperture-v1` in localStorage. No migration or automatic transfer from the separately hosted experiment is possible across origins. To move an existing world, export its entire workspace from the old preview menu, then import the JSON in the integrated world. Export before clearing site data. Undo/redo is session-only. Hole backup/restore currently excludes this separate storage key.

Text/Markdown is now connected to Hole Files through explicit user actions. Luma/Form/ScenePilot editing, autonomous AI and multiplayer remain future integration work. The recovered companion bridge is not loaded: this repository has no corresponding UCO companion server. Its control reports that limitation without requesting credentials or initiating network calls. Deterministic proposals work offline without an account or paid API.

Verification: `npm run build`, `npm test`, and browser checks recorded during integration. Added tests cover persistence roundtrip, shared material across lenses, branch isolation/commit, scoped JSON transfer, external-action permission boundaries and emitted assets/offline coverage. The original kit’s claimed nine tests were not present in the recovered hosted repository; these are newly executed checks.

Final verification: build succeeded; all 667 tests passed. Browser checks verified App Drawer launch and its local route, Space/Meaning lens switching, Talk Bar Seed creation, undo/redo, reload persistence, and the 390×844 mobile Field drawer. Import validation rejects malformed render values. Integration screenshot: `docs/evidence/aperture-launch.png`. Production deployment was not performed.

## Supplied kit verification

Compared `HoleOS_Aperture_Integration_Kit_v1.zip` with the recovered source. ZIP integrity passed. CSS is identical; model differences are the integration’s import validation, and UI differences explain the missing companion service. Adopted the kit’s collision-resistant `/aperture/assets/` layout and retained its optional bridge as a separate, unloaded asset. Original nine kit tests now run unchanged against the built model alongside integration tests. The kit’s documents describe proposed later phases; they do not authorize deployment, external actions, or claim cross-app editing is complete.

Kit follow-up verification: `npm run build` succeeded and all 676 tests passed, including all nine supplied core tests. Confirmed emitted HTML uses `./assets/` and the four namespaced assets exist. No deployment or shared-storage migration was performed.

## First shared-file workflow and hosted release

`aperture-files.js` connects explicit file selection to the existing Hole Core on the same origin. A Seed holds only `{schema, assetId, versionId, previousVersionId?}`; file bytes stay in Core. Text and Markdown up to 256 KB can be selected, created, edited, and restored. Commits retain asset/project identity, immutable prior versions, parent lineage and Aperture provenance. A file commit adds a local Trace and moves only the active Branch’s reference. Other Branches retain their pinned versions; stale writes fail without overwriting newer content. “Open latest version” permits deliberate rebinding.

Aperture Undo/Redo changes only world state, never committed Hole files. “Restore previous file version” creates another version; Hole History retains the complete chain. Unsaved text warns on close/reload, but is not automatically checkpointed as a durable draft. File storage and the world are separate acknowledgements: if workspace storage fails, a committed file is still available in Hole Files. Offer packs omit local file references; imported Offer packs cannot inject them. Entire-workspace JSON preserves references but does not contain the linked file bytes. Move those bytes separately or use the full Hole backup on the same origin.

Verification: all 681 tests pass. Hosted preview `https://6aebb0bb9b37dbe0e5a87a06--hole-os-armonon.netlify.app/` passed create/link/edit/reload/restore, actual shared-library file preview, JSON export/import, and a 390×844 mobile Inspector/file editor check. The original desktop and Files remain usable. Browser error log was empty. Tests also verify conflict refusal, failure propagation, original-byte retention, project membership, invalid UTF-8/type/size/Trash rejection, cross-asset restore refusal and scoped Offer privacy. Physical iPhone Safari and separate Chromium were not tested; the hosted browser checks used the Codex in-app browser.

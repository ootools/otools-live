# Body Care unified storage verification — 2026-12-01

## Implemented and reviewed
- Per-reminder `live.reminder.v1` business records are sync-capable. Device settings, separate mini position, import receipt and due-alert claims use localOnly `live.local.v1`.
- CAS writes/deletes with loaded revision; open reminder editor captures its revision independently of refresh. Explicit five-second undo recreates only the exact deletion tombstone. No read-latest-and-overwrite retries.
- Legacy browser state and separate mini position are fully validated before any import writes; create-only import respects existing/tombstoned records, preserves sources and writes receipt last.
- Host-backed serialized actions/polling replace browser snapshot persistence/broadcast authority. Display-only day rollover does not write a shared snapshot. Check-in effects/editor close/delete toast follow actual storage success; errors are visible with reload across all views.
- Host create-only due claims deduplicate competing local windows and validate the authoritative reminder revision both before and after claiming. Already observable check-ins, snoozes and deletions cannot open a stale alert. Reminder and claim records are not a cross-record transaction; a change after the final read can still race window delivery. They provide at-most-one claim, not guaranteed native window delivery during host failure. Host polling is five-second best-effort, not strict real-time.
- Fresh preset defaults contain no fabricated health-history entries. Existing legitimate legacy histories are retained. No user media was persisted by this plugin, so no artificial attachments are created.
- Theme, opacity and notification/window preferences remain device-local; this intentionally means those preferences do not roam.

## Final automated evidence after the review fix pass
- `pnpm --config.verify-deps-before-run=false run test:src`: 19 passed, 0 failed (adapter, controller, real SFC recovery/reopen regressions and existing UI wiring).
- `run test`: 17 passed, 0 failed; eight-locale key parity (108 keys) and all 80 source literal keys valid.
- `run typecheck`: exit 0 (baseline also 0).
- `run build`: exit 0 (47 modules).
- `git diff --check`: exit 0.
- RED→GREEN and final logs in `.superpowers/sdd/2026-12-01-unified-storage/`.

## Final review findings and fixes
- Recovery no longer toggles the first-load readiness gate: the real App/editor remain mounted, preserving unsaved input and the opening CAS revision. Recovery temporarily disables interactions; it never grants a stale draft the latest revision.
- Both mini-open controls await the latest dedicated position record rather than the main panel cache. A failed read displays the storage error and does not open at stale/default coordinates.
- Due claims reject changed/deleted reminder revisions before claim creation and recheck after creation. Tests cover check-in, snooze, deletion and a mutation during the claim write.
- The review's silent save rejection after a remote deletion was reclassified Important: an explicit conflict is shown, while the draft stays in edit mode (no implicit recreation).
- Each finding has an observed failing regression followed by GREEN. Final source suite: 19/19; existing scripts: 17/17. No unresolved final-review findings and no second review round.

## Boundaries
No rendered GUI/native-window, physical multi-device, real WebDAV or cross-platform runtime acceptance was performed. Host synchronization remains opt-in. Browser-only preview now clearly requires a supporting host rather than silently persisting a separate local database. No new dependency, commit, push, release or parent submodule update.

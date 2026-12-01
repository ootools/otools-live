# Body Care unified storage

Continue the approved sequential migration; independent repo, existing main checkout, no new dependency, commit, push or implicit sync activation.

## Approaches
A mirrored browser snapshot leaves two authorities. One synced plugin snapshot causes independent reminders and device-window settings to overwrite each other. Use per-reminder sync-capable records plus device-local records, with compare-and-swap and host-backed cross-window reads.

## Contract
- `live.reminder.v1/<id>` stores allowlisted reminder business fields (including bounded check-in history). Reminder writes/deletes use loaded revisions; an open editor retains its opening revision. Do not re-read latest and overwrite to suppress conflicts. Undo is explicit tombstone recreation against its returned revision within five seconds.
- `live.local.v1/settings`, `/mini-position`, `/legacy-v1` and `/fired-<SHA256(reminder id,due)>` are declared localOnly. Theme/opacity/window/reminder-notification preferences stay on their device. Mini position is a separate record and cannot be overwritten by another window's stale settings.
- Alert dedup is atomic create-only in the host, not a browser localStorage race. Only the winning local window opens a due alert. A host failure is visible, never a pretend claim or an in-memory database fallback.
- Validate the entire legacy browser snapshot and separate mini position before any import writes. Create-only, respect tombstones/other-device records, retain source keys and only mark receipt on complete success. Fresh defaults have existing preset reminders but no fabricated check-in history. No media is persisted today, so no artificial attachments.
- Async initialize gates all three views. Successful saves precede sound/celebration/close/toast; failures are visible with reload and do not silently succeed. Poll host snapshots (bounded 5-second refresh) across windows/devices; queued writes finish before refresh and open editors keep captured revisions. No browser snapshot broadcast authority remains.
- Day rollover is derived locally for display, not a timer writing a whole shared state. User-initiated check-in persists counts/history using the current local date.
- Preserve layout/windows/provider-independent reminder behavior, i18n across eight languages. No claim of real dual-device/native GUI testing.

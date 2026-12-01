# Body Care Unified Storage Implementation Plan

> **For agentic workers:** Execute inline with executing-plans and test-driven-development. Keep existing main checkout, no new dependencies/commits/pushes.

**Goal:** Put reminder business data in sync-capable host records and device-only state in localOnly records.
**Architecture:** A pure dataStore validates and performs CAS/import/claims; store.ts queues UI actions and refreshes host state. Three views await real persistence before success effects.
**Tech Stack:** Vue/TypeScript, host data API, node:test.
**Spec:** docs/superpowers/specs/2026-12-01-unified-storage-design.md

## Global Constraints
- Separate reminder content from device settings/position/alert claims; no browser writes/fallback authority or automatic sync activation.
- Retain legacy sources and tombstones; no blind overwrite; editor revision captured on open.
- No new dependency, commit/push/release or unrelated UI redesign.

## Review Focus
- Two windows claiming the same due alert: exactly one wins.
- Reminder CAS conflict must not close editor or report successful check-in/delete.
- A stale settings snapshot must not move the mini window; settings and position separate.
- Import corruption/partial failure cannot write receipt or overwrite existing/tombstoned data.
- Undo races and paginated resync cannot silently resurrect or omit reminder records.

### Task 1: Host record adapter
**Files:** create src/dataStore.ts, src/dataStore.test.ts; modify plugin.json and package.json test command.
**Interfaces:** createLiveStore(api,legacyLoader,defaults) -> initialize/read, saveReminder(reminder,revision), removeReminder(id,revision), restoreReminder(reminder,tombstoneRevision), saveSettings(settings,revision), savePosition(position,revision), readPosition(), claimAlert(id,due,expectedRevision).
- [x] Write failing behavior tests for sync/local split, strict import/retry/tombstones, editor CAS, explicit undo, paging resync and atomic alert claims.
- [x] Implement adapter and manifest; run tests GREEN.

### Task 2: Store and all views
**Files:** modify src/store.ts, src/main.ts, src/App.vue, src/types.ts and src/components/{MainPanel,MiniWindow,AlertWindow,NewReminderDrawer,PreferencesDrawer}.vue, all i18n/*.json; add src/storageWiring.test.ts.
**Interfaces:** adapter returns reminder revisions and local setting/position revisions. UI store exports storageReady/storageError, reloadStorage, async mutation results; open editor passes captured reminder revision.
- [x] Add failing persistence-wiring/success-order checks. Replace legacy write/broadcast authority, retain read-only import and separate local position.
- [x] Gate initialization, await success in UI, derive day rollover without writes and poll via the serialized action queue.
- [x] Run node tests/scripts/i18n, typecheck, build and diff check; final independent review and important fixes RED→GREEN. Record evidence/limits and update total ledger.

import assert from 'node:assert/strict';
import test from 'node:test';
import { openAlertWindow, openMainPanelWindow, openMiniWindow } from '../src/windows.ts';

for (const [name, open, windowId, expectedType] of [
  ['alert', () => openAlertWindow('water'), 'reminder-alert', 'workspace'],
  ['main', openMainPanelWindow, 'reminder-main', 'workspace'],
  ['mini', () => openMiniWindow({ x: 120, y: 80 }), 'reminder-mini', 'overlay'],
]) {
  test(`${name} explicitly selects its native window type`, async () => {
    const previous = globalThis.window;
    const calls = [];
    globalThis.window = { __TAURI_INTERNALS__: { invoke: async (...args) => calls.push(args) } };
    try {
      assert.equal(await open(), true);
      assert.equal(calls.length, 1);
      const [command, args] = calls[0];
      assert.equal(command, 'open_custom_plugin_window');
      assert.equal(args.windowId, windowId);
      // An omitted option inherits the manifest's overlay default in the host.
      assert.equal(args.options.windowType, expectedType);
      if (name === 'mini') assert.deepEqual([args.options.x, args.options.y], [120, 80]);
    } finally {
      if (previous === undefined) delete globalThis.window;
      else globalThis.window = previous;
    }
  });
}

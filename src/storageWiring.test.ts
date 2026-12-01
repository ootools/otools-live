import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(name:string)=>readFileSync(new URL(name,import.meta.url),'utf8');
test('all authoritative store writes use host records, not browser snapshots or broadcast payloads',()=>{
 const source=read('./store.ts');assert.match(source,/createLiveStore/);assert.doesNotMatch(source,/localStorage\.setItem|channel\?\.postMessage|new BroadcastChannel/);
 assert.match(source,/storageReady/);assert.match(source,/reloadStorage/);assert.match(source,/claimAlert/);
});
test('success effects await real storage and editors retain the opening revision',()=>{
 assert.match(read('./components/AlertWindow.vue'),/await checkIn\(/);assert.match(read('./components/AlertWindow.vue'),/await snooze\(/);
 assert.match(read('./components/MainPanel.vue'),/await removeReminder\(/);assert.match(read('./components/MiniWindow.vue'),/await checkIn\(/);
 assert.match(read('./components/NewReminderDrawer.vue'),/source\?\.storageRevision/);assert.match(read('./components/NewReminderDrawer.vue'),/await updateReminder\(/);
 assert.doesNotMatch(read('./components/PreferencesDrawer.vue'),/localStorage\.setItem/);
});
test('first load gates every view, while new default health metrics contain no fabricated history',()=>{
 assert.match(read('./App.vue'),/storageReady/);assert.match(read('./main.ts'),/reloadStorage/);
 assert.doesNotMatch(read('./store.ts'),/const counts = \[3, 5, 4, 6, 2, 7, 4\]/);
 const manifest=JSON.parse(read('../plugin.json'));assert.deepEqual(manifest.pluginData.localOnly,['live.local.v1']);
});

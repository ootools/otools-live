/**
 * i18n 守门：缺键在运行时只会显示原始 key，vite/cargo 都拦不住。
 * 检查 1）八语言键集合完全一致；2）源码里 t('...') 字面量全部有译值。
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localesDir = path.join(root, 'i18n');
const files = fs.readdirSync(localesDir).filter((name) => name.endsWith('.json')).sort();
const dictionaries = new Map();
for (const file of files) {
  dictionaries.set(file.replace(/\.json$/, ''), JSON.parse(fs.readFileSync(path.join(localesDir, file), 'utf8')));
}
const reference = dictionaries.get('zh-CN');
if (!reference) {
  console.error('✗ 缺少 i18n/zh-CN.json');
  process.exit(1);
}
const keys = Object.keys(reference);
let failed = false;
for (const [locale, dict] of dictionaries) {
  const missing = keys.filter((key) => !(key in dict));
  const extra = Object.keys(dict).filter((key) => !(key in reference));
  if (missing.length || extra.length) {
    failed = true;
    console.error(`✗ ${locale}: 缺 ${missing.length} 键 [${missing.join(', ')}] 多 ${extra.length} 键 [${extra.join(', ')}]`);
  }
}
if (!failed) console.log(`✓ ${dictionaries.size} 种语言，键集合一致（${keys.length} 键）`);

function walk(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|vue)$/.test(name)) out.push(full);
  }
  return out;
}
const used = new Set();
for (const file of walk(path.join(root, 'src'))) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)) used.add(match[1]);
}
const unknown = [...used].filter((key) => !(key in reference));
if (unknown.length) {
  failed = true;
  console.error(`✗ 源码引用了不存在的 i18n 键：${unknown.join(', ')}`);
} else {
  console.log(`✓ 源码中 ${used.size} 个字面量键全部有译值`);
}
if (failed) process.exit(1);

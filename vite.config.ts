import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 独立仓库：只依赖 npm 发布的 otools-plugin-sdk，不引用宿主仓的任何脚本或源码。
const manifest = JSON.parse(
  readFileSync(fileURLToPath(new URL('./plugin.json', import.meta.url)), 'utf8'),
) as { uuid?: string; packid?: string };
const pluginIdentity = manifest.uuid?.trim() || manifest.packid?.trim() || '';

export default defineConfig({
  // 宿主从 file:// 或插件 origin 加载 dist/index.html，必须用相对路径。
  base: './',
  plugins: [vue()],
  define: {
    __OTOOLS_PLUGIN_UUID__: JSON.stringify(pluginIdentity),
  },
  server: {
    host: '127.0.0.1',
    port: 6593,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});

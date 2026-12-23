import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';

/**
 * What the page may load and talk to: itself, the API (and its socket) and pictures / 3D files over https. Nothing
 * else, so a script that gets in by mistake cannot run and has nowhere to send the customer's login.
 */
function csp(api: string): Plugin {
  const { origin } = new URL(api);
  const regeln = [
    "default-src 'self'",
    // (the 3D decoders are WebAssembly)
    "script-src 'self' 'wasm-unsafe-eval' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `connect-src 'self' data: blob: ${origin} ${origin.replace(/^http/, 'ws')} https://*.amazonaws.com`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: regeln }, injectTo: 'head-prepend' },
    ],
  };
}

/** Every text file also as .gz: nginx sends it as it is (gzip_static) and never spends CPU on packing */
const gepackt: Plugin = {
  name: 'gepackt',
  apply: 'build',
  closeBundle() {
    const ordner = join(import.meta.dirname, 'dist');
    for (const datei of readdirSync(ordner, { recursive: true, encoding: 'utf8' })) {
      if (!/\.(js|css|html|wasm)$/.test(datei)) continue;
      const pfad = join(ordner, datei);
      writeFileSync(`${pfad}.gz`, gzipSync(readFileSync(pfad), { level: 9 }));
    }
  },
};

export default defineConfig(({ mode }) => {
  const api = loadEnv(mode, import.meta.dirname, 'VITE_').VITE_API_ENDPOINT;
  if (!api) throw new Error('VITE_API_ENDPOINT is missing: cp .env.example .env');
  return {
    plugins: [preact(), tailwindcss(), csp(api), gepackt],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 3004, strictPort: true },
    preview: { port: 3004, strictPort: true },
    build: { target: 'es2022', chunkSizeWarningLimit: 800 },
  };
});

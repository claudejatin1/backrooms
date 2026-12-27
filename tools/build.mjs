// Packs the whole game into one HTML file that opens without a server.
//   npm i esbuild && node tools/build.mjs  ->  unlet.html
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const three = { name: 'three', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: resolve(root, 'vendor/three.module.min.js') })); } };
const out = await build({ entryPoints: [resolve(root, 'src/main.js')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, plugins: [three], legalComments: 'inline' });
let html = await readFile(resolve(root, 'index.html'), 'utf8');
const css = await readFile(resolve(root, 'styles/main.css'), 'utf8'), js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');
html = html.replace(/<!-- install -->[\s\S]*<!-- \/install -->\n/, '').replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace(/<link[^>]*modulepreload[^>]*>\s*/g, '').replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '').replace(/<script type="module"[^>]*><\/script>/, () => `<script>addEventListener('DOMContentLoaded',()=>{${js}\n})</script>`);
await writeFile(resolve(root, 'unlet.html'), html);
console.log('unlet.html', (html.length / 1024).toFixed(0) + ' KB');

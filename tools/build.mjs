import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'index.html');

const result = await build({
  entryPoints: [join(root, 'src', 'app.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  legalComments: 'none',
  write: false,
  target: ['es2020'],
});
const js = result.outputFiles[0].text;
const glb = readFileSync(join(root, 'assets', 'charolais-bull.glb')).toString('base64');
const threeLicense = readFileSync(join(root, 'node_modules', 'three', 'LICENSE'), 'utf8');
const template = readFileSync(join(root, 'src', 'template.html'), 'utf8');

const html = template
  .replace('/*__THREE_LICENSE__*/', () => '/*! three.js (bundled below)\n' + threeLicense.replace(/\*\//g, '* /') + '*/')
  .replace('__COW_GLB_BASE64__', () => glb)
  .replace('/*__APP_JS__*/', () => js.replace(/<\/script/gi, '<\\/script'));

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`built ${out} (${(html.length / 1024 / 1024).toFixed(2)} MB)`);

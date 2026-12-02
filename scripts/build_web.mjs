import { copyFile, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const defaultOutput = join(root, 'dist/web');
const output = process.argv[2] ? resolve(root, process.argv[2]) : defaultOutput;
const dataset = 'pptx_extracted';
const manifest = 'slides.json';
const records = JSON.parse(await readFile(join(root, dataset, manifest), 'utf8'));
const images = new Set(records.map(record => record.image_path));
await mkdir(dirname(output), { recursive: true });
const stage = await mkdtemp(join(dirname(output), '.web-'));

try {
  // A classic, self-contained script also loads from Electron's file: URLs.
  await build({
    absWorkingDir: root,
    entryPoints: ['app/viewer.tsx'],
    outfile: join(stage, 'viewer.js'),
    bundle: true,
    format: 'iife',
    minify: true,
  });
  for (const file of ['index.html', 'viewer.css']) {
    await copyFile(join(root, 'app', file), join(stage, file));
  }
  for (const file of [manifest, ...images]) {
    const target = join(stage, dataset, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(root, dataset, file), target);
  }
  if (output === defaultOutput) await rm(output, { recursive: true, force: true });
  await rename(stage, output);
} finally {
  await rm(stage, { recursive: true, force: true });
}

console.log(`Built ${relative(root, output)} with ${records.length} slides and ${images.size} images`);

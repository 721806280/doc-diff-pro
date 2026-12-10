import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

const RELEASE_META = /(<meta name="docdiff-release" content=")[^"]+"/;
const THEME_COLOR = '#4f46e5';
const ICONS = [
  { src: 'pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: 'pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: 'pwa/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
];
const APPLE_ICON = 'pwa/apple-touch-icon.png';
const MANIFEST = 'manifest.webmanifest';

export function pwaBuild(mode: string | undefined): Plugin | undefined {
  if (!mode) return;
  if (mode !== 'enabled' && mode !== 'retire') throw new Error('VITE_PWA_MODE must be enabled or retire.');
  let config: ResolvedConfig;
  return {
    name: 'doc-diff-pro:pwa',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    transformIndexHtml() {
      if (mode !== 'enabled') return;
      return [
        { tag: 'meta', attrs: { name: 'docdiff-release', content: 'pending' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'theme-color', content: THEME_COLOR }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'manifest', href: config.base + MANIFEST }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: config.base + APPLE_ICON }, injectTo: 'head' }
      ];
    },
    writeBundle: {
      order: 'post',
      handler: () => writePwaBuild(resolve(config.root, config.build.outDir), config.base, mode)
    }
  };
}

export async function writePwaBuild(outDir: string, base: string, mode: 'enabled' | 'retire'): Promise<void> {
  const origin = 'https://doc-diff.invalid';
  const scope = new URL(base, origin);
  if (!base.startsWith('/') || scope.origin !== origin || scope.search || scope.hash || !scope.pathname.endsWith('/')) {
    throw new Error('PWA builds require a deployment path such as / or /doc-diff-pro/.');
  }
  const cachePrefix = `docdiff-pwa:${encodeURIComponent(scope.pathname)}:`;
  const workerPath = join(outDir, 'sw.js');
  if (mode === 'retire') {
    const worker = await readFile(new URL('./retire-sw.js', import.meta.url), 'utf8');
    await writeFile(workerPath, `const cachePrefix = ${JSON.stringify(cachePrefix)};\n${worker}`);
    return;
  }

  const icons = [...ICONS.map(({ src }) => src), APPLE_ICON];
  await mkdir(join(outDir, 'pwa'), { recursive: true });
  await Promise.all(
    icons.map((icon) => cp(new URL(`./icons/${icon.slice('pwa/'.length)}`, import.meta.url), join(outDir, icon)))
  );
  const manifest = {
    id: scope.pathname,
    name: 'DocDiff Pro',
    short_name: 'DocDiff Pro',
    description: 'Compare DOCX documents on your device.',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#edf1f5',
    theme_color: THEME_COLOR,
    icons: ICONS
  };
  await writeFile(join(outDir, MANIFEST), JSON.stringify(manifest, null, 2) + '\n');

  const assetDir = join(outDir, 'assets');
  const files = (await readdir(assetDir, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile() && !entry.name.endsWith('.map'))
    .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).split(sep).join('/'));
  files.push(MANIFEST, ...icons, 'samples/baseline.docx', 'samples/revised.docx');
  const assets = Object.fromEntries(
    await Promise.all(files.sort().map(async (file) => [file, integrity(await readFile(join(outDir, file)))] as const))
  );

  const htmlPath = join(outDir, 'index.html');
  const html = await readFile(htmlPath, 'utf8');
  if (!RELEASE_META.test(html)) throw new Error('Missing PWA release metadata in the built index.html.');
  const template = html.replace(RELEASE_META, '$1pending"');
  const worker = await readFile(new URL('./sw.js', import.meta.url), 'utf8');
  const version = createHash('sha256')
    .update(JSON.stringify([cachePrefix, template, assets, worker]))
    .digest('hex')
    .slice(0, 24);
  const entry = template.replace(RELEASE_META, (_match, prefix: string) => `${prefix}${version}"`);
  assets['index.html'] = integrity(entry);
  await writeFile(htmlPath, entry);
  await writeFile(workerPath, `const release = ${JSON.stringify({ cachePrefix, version, assets })};\n${worker}`);
}

function integrity(bytes: Buffer | string): string {
  return `sha256-${createHash('sha256').update(bytes).digest('base64')}`;
}

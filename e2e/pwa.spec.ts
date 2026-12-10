import { expect, test as base, type Page } from '@playwright/test';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { cp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { writePwaBuild } from '../scripts/pwa/build';

const BASE_PATH = process.env.VITE_BASE_PATH?.trim() || '/doc-diff-pro/';
const DIST = resolve('dist');
const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
};
type Files = Map<string, Buffer>;
const run = promisify(execFile);

const test = base.extend<{ site: Awaited<ReturnType<typeof createSite>> }>({
  site: async ({ browser }, use) => {
    expect(browser.browserType().name()).toBe('chromium');
    const site = await createSite();
    try {
      await use(site);
    } finally {
      await site.close();
    }
  }
});

test('exposes a valid manifest and accepts a fresh prompt for reinstallation', async ({ page, context, site }) => {
  await page.addInitScript(() => {
    window.__DOC_DIFF_CONFIG__ = { showSampleDocuments: false };
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(site.url);
  await expect(page.getByText('离线资源已就绪，下次打开即可离线使用', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '加载示例', exact: true })).toHaveCount(0);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', BASE_PATH + 'manifest.webmanifest');

  const devtools = await context.newCDPSession(page);
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
  // Playwright's isolated contexts cannot install apps into the OS.
  expect(installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito')).toEqual([]);
  await devtools.detach();

  await offerInstall(page);
  const install = page.getByRole('button', { name: '安装应用', exact: true });
  await expect(install).toBeInViewport();
  await install.click();
  await expect(install).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, 'installPromptCalls') as number)).toBe(1);
  await offerInstall(page);
  await expect(install).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(install).toHaveCount(0);
  await offerInstall(page);
  await expect(install).toBeVisible();
  await install.click();
  expect(await page.evaluate(() => Reflect.get(window, 'installPromptCalls') as number)).toBe(2);
});

test('prepares a new offline session after clearing site data', async ({ page, context, site }) => {
  await page.goto(site.url);
  await expect(page.getByText('离线资源已就绪，下次打开即可离线使用', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    localStorage.setItem('doc-diff-locale', 'en');
    await caches.open('site-data-probe');
  });

  const blank = await context.newPage();
  const devtools = await context.newCDPSession(blank);
  await page.close();
  await devtools.send('Storage.clearDataForOrigin', { origin: new URL(site.url).origin, storageTypes: 'all' });
  await devtools.detach();

  expect((await blank.goto(site.url))?.fromServiceWorker()).toBe(false);
  await expect(blank.getByText('离线资源已就绪，下次打开即可离线使用', { exact: true })).toBeVisible();
  expect(await blank.evaluate(() => localStorage.getItem('doc-diff-locale'))).toBeNull();
  expect(await blank.evaluate(() => caches.keys())).not.toContain('site-data-probe');

  site.setOnline(false);
  await context.setOffline(true);
  const reopened = await context.newPage();
  expect((await reopened.goto(site.url))?.fromServiceWorker()).toBe(true);
  await expect(reopened.getByText('离线可用', { exact: true })).toBeVisible();
});

test('keeps online comparison available when the first offline preparation fails', async ({ page, context, site }) => {
  const release = await readBuild(DIST);
  const incomplete = new Map(release);
  incomplete.delete('samples/revised.docx');
  site.publish(incomplete);
  await page.goto(site.url);
  await expect(page.getByText('离线资源暂未就绪，请联网后重新打开。', { exact: true })).toBeVisible();
  await loadDocuments(page);

  site.publish(release);
  const recovery = await context.newPage();
  await recovery.goto(site.url);
  await expect(recovery.getByText('离线资源已就绪，下次打开即可离线使用', { exact: true })).toBeVisible();
  site.setOnline(false);
  await context.setOffline(true);
  const offline = await context.newPage();
  expect((await offline.goto(site.url))?.fromServiceWorker()).toBe(true);
  await expect(offline.getByText('离线可用', { exact: true })).toBeVisible();
});

test('reopens with the origin unavailable and compares local files and samples on first use', async ({
  page,
  context,
  site
}) => {
  await page.goto(site.url);
  await expect(page.getByText('离线资源已就绪，下次打开即可离线使用', { exact: true })).toBeVisible();
  const online = await context.newPage();
  await online.goto(site.url);
  await expect(online.getByText('离线可用', { exact: true })).toBeVisible();
  expect(await online.evaluate(async () => (await fetch('./unlisted.docx')).ok)).toBe(true);
  const hasUnlistedFile = await online.evaluate(async () =>
    Boolean(await caches.match(new URL('./unlisted.docx', location.href).href))
  );
  expect(hasUnlistedFile).toBe(false);
  await online.close();
  site.setOnline(false);
  await context.setOffline(true);

  const offline = await context.newPage();
  expect((await offline.goto(site.url))?.fromServiceWorker()).toBe(true);
  await expect(pageRelease(offline)).toHaveAttribute('content', /^[a-f0-9]{24}$/);
  await expect(offline.getByText('离线可用', { exact: true })).toBeVisible();
  const compareWorker = offline.waitForEvent('worker');
  await loadDocuments(offline);
  expect(new URL((await compareWorker).url()).pathname).toContain(BASE_PATH + 'assets/diffWorker-');
  await offline.locator('img[data-ddv-image-change="revised"]').first().click();
  await offline.getByRole('button', { name: '差异叠加', exact: true }).click();
  await expect(offline.locator('.image-preview-difference-canvas')).toBeVisible();

  const samples = await context.newPage();
  expect((await samples.goto(site.url))?.fromServiceWorker()).toBe(true);
  await samples.getByRole('button', { name: '加载示例', exact: true }).click();
  await expect(samples.locator('.floating-navigator')).toBeVisible({ timeout: 30_000 });
});

test('recovers missing assets without requiring a different worker version', async ({ page, context, site }) => {
  await page.goto(site.url);
  await expect(page.getByText('离线资源已就绪，下次打开即可离线使用', { exact: true })).toBeVisible();
  const app = await context.newPage();
  await app.goto(site.url);
  await expect(app.getByText('离线可用', { exact: true })).toBeVisible();
  const deleted = await app.evaluate(async () => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      const parser = (await cache.keys()).find((request) => /\/assets\/lib-.*\.js$/.test(request.url));
      if (parser) return cache.delete(parser);
    }
    return false;
  });
  expect(deleted).toBe(true);

  site.setOnline(false);
  await context.setOffline(true);
  const fallback = await app.reload();
  expect(fallback?.status()).toBe(503);
  expect(fallback?.fromServiceWorker()).toBe(true);
  await expect(app.getByText(/离线资源不完整/)).toBeVisible();

  site.setOnline(true);
  await context.setOffline(false);
  expect((await app.reload())?.status()).toBe(200);
  await expect(app.getByText('离线可用', { exact: true })).toBeVisible();
  site.setOnline(false);
  await context.setOffline(true);
  await app.reload();
  await loadDocuments(app);
});

test('keeps open reviews on one version and retires the app worker after closing them', async ({
  page,
  context,
  site
}, testInfo) => {
  await page.goto(site.url);
  await expect(page.getByText('离线资源已就绪，下次打开即可离线使用', { exact: true })).toBeVisible();
  const firstRelease = await pageRelease(page).getAttribute('content');
  const review = await context.newPage();
  await review.goto(site.url);
  await expect(review.getByText('离线可用', { exact: true })).toBeVisible();
  await loadDocuments(review);

  const revisedDir = testInfo.outputPath('revised-build');
  await cp(DIST, revisedDir, { recursive: true });
  const currentEntry = await readFile(join(revisedDir, 'index.html'), 'utf8');
  await writeFile(
    join(revisedDir, 'index.html'),
    currentEntry.replace('</title>', '</title><!-- revised test build -->')
  );
  await writePwaBuild(revisedDir, BASE_PATH, 'enabled');
  const revisedFiles = await readBuild(revisedDir);
  const parser = Array.from(revisedFiles.keys()).find((name) => /^assets\/lib-.*\.js$/.test(name))!;
  site.publish(new Map(revisedFiles).set(parser, Buffer.from('<!doctype html><p>Unexpected HTML response</p>')));
  expect(await updateWorker(review)).toBe('redundant');
  await expect(review.locator('.floating-navigator')).toBeVisible();
  const other = await context.newPage();
  await other.goto(site.url);
  await expect(pageRelease(other)).toHaveAttribute('content', firstRelease!);
  await loadDocuments(other);

  site.publish(revisedFiles);
  expect(await updateWorker(review)).toBe('installed');
  await expect(page.getByText(/新版已就绪/)).toBeVisible();
  const waiting = await context.newPage();
  await waiting.goto(site.url);
  await expect(pageRelease(waiting)).toHaveAttribute('content', firstRelease!);
  await waiting.close();
  await review.close();
  await other.close();
  await expect.poll(() => workerState(page)).toEqual({ active: 'activated', waiting: false });

  const updated = await context.newPage();
  await updated.goto(site.url);
  await expect(pageRelease(updated)).not.toHaveAttribute('content', firstRelease!);
  await expect(updated.getByText('离线可用', { exact: true })).toBeVisible();
  const otherCache = 'docdiff-pwa:%2Funrelated%2F:another-release';
  await updated.evaluate((name) => caches.open(name), otherCache);

  const retiredDir = testInfo.outputPath('retired-build');
  await buildVariant(retiredDir, BASE_PATH, 'retire');
  site.publish(await readBuild(retiredDir));
  expect(await updateWorker(updated)).toBe('installed');
  await updated.close();
  await expect.poll(() => workerState(page)).toBeNull();
  expect(await page.evaluate(() => caches.keys())).toEqual([otherCache]);
  const online = await context.newPage();
  const response = await online.goto(site.url);
  expect(response?.status()).toBe(200);
  expect(response?.fromServiceWorker()).toBe(false);
  await expect(online.locator('link[rel="manifest"]')).toHaveCount(0);
  await expect(online.getByRole('button', { name: '加载示例', exact: true })).toBeVisible();
});

test('replaces a legacy query-string worker at the same scope', async ({ page, context, site }) => {
  const updatedFiles = await readBuild(DIST);
  const legacyScript =
    "self.addEventListener('install', () => self.skipWaiting());" +
    "self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));";
  site.publish(
    new Map(updatedFiles)
      .set('index.html', Buffer.from('<!doctype html><title>Previous release</title>'))
      .set('sw.js', Buffer.from(legacyScript))
  );
  await page.goto(site.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('./sw.js?v=legacy');
    await navigator.serviceWorker.ready;
    await caches.open('doc-diff-pro-legacy');
  });
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
    .toBe(site.url + 'sw.js?v=legacy');
  site.publish(updatedFiles);

  const revised = await context.newPage();
  await revised.goto(site.url);
  await expect(revised.getByText(/新版已就绪/)).toBeVisible();
  const registration = await revised.evaluate(async () => {
    const current = await navigator.serviceWorker.getRegistration();
    return { scope: current?.scope, script: current?.waiting?.scriptURL };
  });
  expect(registration).toEqual({ scope: site.url, script: site.url + 'sw.js' });
  await page.close();
  await revised.close();

  await expect(async () => {
    const reopened = await context.newPage();
    try {
      await reopened.goto(site.url);
      expect(await reopened.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(site.url + 'sw.js');
      await expect(reopened.getByText('离线可用', { exact: true })).toBeVisible();
      expect(await reopened.evaluate(() => caches.keys())).toContain('doc-diff-pro-legacy');
    } finally {
      await reopened.close();
    }
  }).toPass({ timeout: 10_000 });
});

for (const path of ['/', '/document-tools/']) {
  test(`installs and reopens offline at ${path}`, async ({ browser }, testInfo) => {
    const outDir = testInfo.outputPath('site-build');
    await buildVariant(outDir, path, 'enabled');
    const site = await createSite(outDir, path);
    const context = await browser.newContext({
      locale: 'zh-CN',
      viewport: { width: 320, height: 740 },
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1'
    });
    try {
      const page = await context.newPage();
      await page.goto(site.url);
      await expect(page.getByText('离线资源已就绪，下次打开即可离线使用', { exact: true })).toBeVisible();
      const manifest = await page.request.get(site.url + 'manifest.webmanifest');
      expect(await manifest.json()).toMatchObject({ id: path, start_url: './', scope: './', display: 'standalone' });
      expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(site.url);
      const instructions = page.getByRole('button', { name: '添加到主屏幕', exact: true });
      await expect(instructions).toBeInViewport();
      await expect(page.getByRole('button', { name: '加载示例', exact: true })).toBeInViewport();
      await instructions.click();
      await expect(page.getByText(/从新图标联网打开一次/)).toBeVisible();

      site.setOnline(false);
      await context.setOffline(true);
      await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      const reopened = await context.newPage();
      expect((await reopened.goto(site.url + 'index.html'))?.fromServiceWorker()).toBe(true);
      await expect(reopened.getByText('离线可用', { exact: true })).toBeVisible();
      await expect(reopened.getByRole('button', { name: '添加到主屏幕', exact: true })).toHaveCount(0);
    } finally {
      await context.close();
      await site.close();
    }
  });
}

function pageRelease(page: Page) {
  return page.locator('meta[name="docdiff-release"]');
}

async function offerInstall(page: Page): Promise<void> {
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.defineProperty(event, 'prompt', {
      value: () => {
        const previous = Reflect.get(window, 'installPromptCalls') as number | undefined;
        Reflect.set(window, 'installPromptCalls', (previous ?? 0) + 1);
        return Promise.resolve({ outcome: 'dismissed' });
      }
    });
    window.dispatchEvent(event);
  });
}

async function loadDocuments(page: Page): Promise<void> {
  await page.locator('input[type="file"]').nth(0).setInputFiles('e2e/fixtures/structure-images-original.docx');
  await page.locator('input[type="file"]').nth(1).setInputFiles('e2e/fixtures/structure-images-revised.docx');
  await expect(page.locator('.floating-navigator')).toBeVisible();
}

function workerState(page: Page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration ? { active: registration.active?.state, waiting: Boolean(registration.waiting) } : null;
  });
}

function updateWorker(page: Page): Promise<ServiceWorkerState> {
  return page.evaluate(async () => {
    const registration = (await navigator.serviceWorker.getRegistration())!;
    const finished = new Promise<ServiceWorkerState>((resolve) =>
      registration.addEventListener(
        'updatefound',
        () => {
          const worker = registration.installing!;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' || worker.state === 'redundant') resolve(worker.state);
          });
        },
        { once: true }
      )
    );
    await registration.update();
    return finished;
  });
}

async function readBuild(dir: string): Promise<Files> {
  const files = (await readdir(dir, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return new Map(
    await Promise.all(
      files.map(async (entry) => {
        const file = join(entry.parentPath, entry.name);
        return [relative(dir, file).split(sep).join('/'), await readFile(file)] as const;
      })
    )
  );
}

async function buildVariant(outDir: string, base: string, mode: 'enabled' | 'retire'): Promise<void> {
  await run(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'build', '--outDir', outDir], {
    env: { ...process.env, VITE_BASE_PATH: base, VITE_PWA_MODE: mode }
  });
}

async function createSite(outDir = DIST, base = BASE_PATH) {
  let files = await readBuild(outDir);
  let online = true;
  const server = createServer((request, response) => {
    if (!online) {
      response.destroy();
      return;
    }
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    const name = path.slice(base.length) || 'index.html';
    const body = path.startsWith(base)
      ? name === 'unlisted.docx'
        ? Buffer.from('Synthetic file outside the precache list')
        : files.get(name)
      : undefined;
    if (!body) {
      response.writeHead(404).end();
      return;
    }
    response
      .writeHead(200, {
        'Content-Type': CONTENT_TYPES[extname(name)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store'
      })
      .end(body);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}${base}`,
    publish: (update: Files) => {
      files = update;
    },
    setOnline: (value: boolean) => {
      online = value;
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      })
  };
}

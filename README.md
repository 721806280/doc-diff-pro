<p align="center">
  <a href="https://721806280.github.io/doc-diff-pro/">
    <img src="./favicon.svg" alt="DocDiff Pro logo" width="88" height="88">
  </a>
</p>

<h1 align="center">DocDiff Pro</h1>

<p align="center">Compare the text, images, and equations in two .docx files locally in your browser.</p>

<p align="center">
  <a href="https://721806280.github.io/doc-diff-pro/"><strong>Live Demo</strong></a>
  ·
  <a href="./README.zh-CN.md">中文说明</a>
  ·
  <a href="./LICENSE">MIT License</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61dafb?logo=react&amp;logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&amp;logoColor=white" alt="Vite 8">
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript 6">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a>
  ·
  <a href="#install-and-work-offline">Install and work offline</a>
  ·
  <a href="#deployment">Deployment</a>
  ·
  <a href="#third-party-integration">Third-party integration</a>
  ·
  <a href="#development-and-testing">Development and testing</a>
</p>

<a name="quick-start"></a>

## 🚀 Quick Start

1. Select **Load sample** to try a comparison with two built-in documents. [Open the live demo](https://721806280.github.io/doc-diff-pro/)
2. Drop the original `.docx` into **A** and the revised version into **B**, or click each pane to choose a file. The comparison starts when both files are loaded. The default limit is **25 MB per file**.
3. Step through the changes from the result bar or jump to a spot on the difference map. On a small screen, use the pane selector to switch between A and B.

| To                                   | Press                                     |
| ------------------------------------ | ----------------------------------------- |
| Go to the previous or next change    | `Alt+↑` / `Alt+↓` (use `Option` on macOS) |
| Ignore or restore the current change | `I` with **Difference ignore** enabled    |

### 🔎 Review the changes

- In **Compare settings**, choose **Semantic** for a quick pass, **Word** to check edits, or **Character** to proofread. The comparison rules let you ignore spacing differences, normalize character width, and filter layout text such as page numbers.
- Follow both documents with synchronized scrolling and use the table hints to find changes to table structure. Enable **Difference ignore** to set aside changes you’ve already reviewed or handle similar changes together.
- Open image pairs side by side to zoom, rotate, or view a difference overlay. Scanned pages embedded in a document are compared as images.

DocDiff Pro also compares native Word equations and link destinations. Text similarity is calculated from normalized text, so it can read 100% even when a picture, equation, or link has changed.

Use the toolbar to switch between English and Chinese or choose light, dark, or system appearance.

<a name="install-and-work-offline"></a>

## 📲 Install and Work Offline

The live demo supports installation through your browser.

- In desktop **Chrome or Edge**, use the install icon in the address bar or the browser menu. To uninstall, open the installed app’s menu in Chrome or visit `edge://apps` in Edge.
- On **Android**, install from Chrome’s menu. To uninstall, long-press the app icon and choose **Uninstall**, or use the system app settings.
- On **iPhone or iPad**, choose **Share** → **Add to Home Screen** in Safari. Turn on **Open as Web App** if shown. To uninstall, long-press the icon and choose **Delete App**.

### 📴 Compare offline

Open DocDiff Pro online once in the browser or installed app you’ll use offline. Its Service Worker caches the interface, comparison code, and built-in samples. Once the cache is ready, you can reopen the app offline and compare `.docx` files on your device.

> 🔒 Documents, results, and ignored changes stay in the current session. Clear the site’s data in your browser to remove the offline cache and saved preferences.

When the app says an update is ready, finish your review, close all DocDiff Pro windows and tabs, then reopen it.

<a name="deployment"></a>

## 📦 Deployment

After `pnpm install`, choose a build command and publish the resulting `dist` directory to your static host.

| Build           | Command                            |
| --------------- | ---------------------------------- |
| Standard site   | `pnpm build`                       |
| Installable PWA | `VITE_PWA_MODE=enabled pnpm build` |

The default path is `/doc-diff-pro/`. Prefix the build command with `VITE_BASE_PATH=/` for the site root or `VITE_BASE_PATH=/document-tools/` for a subdirectory.

Serve the PWA over HTTPS, or use localhost for preview. Deploy the whole `dist` directory from the same build so the cache can load a matching set of files. This repository’s GitHub Pages workflow enables PWA by default.

To retire an existing PWA, build with `VITE_PWA_MODE=retire` and publish to the same path. The Service Worker clears that deployment’s offline cache and unregisters itself after the old windows close. For GitHub Pages, set the Actions variable `DOC_DIFF_PWA_MODE` to `retire`.

<a name="third-party-integration"></a>

## 🔌 Third-Party Integration

For a standard build, place `runtime-config.js` beside the generated `index.html`. Load it from the same origin before the app’s entry module.

```html
<script src="./runtime-config.js"></script>
```

```js
// runtime-config.js
window.__DOC_DIFF_CONFIG__ = {
  documentInput: 'external',
  showSampleDocuments: false
};
```

Use `documentInput: 'both'` to keep the file picker alongside the API. Set `maxDocxSizeMb` to change the per-file limit. [Configuration options and defaults](./src/config/deploymentConfig.ts)

Run the following once `doc-diff-pro:ready` fires or `window.DocDiffPro?.ready` is true. Call `compareDocuments` with two browser `File` objects.

```js
const api = window.DocDiffPro;
api.on('result', ({ summary }) => console.log(summary.total));

function compareDocuments(baseline, revised) {
  return api.loadDocuments({ baseline, revised });
}
```

Await `loadDocuments()` to get `{ sequence }` after import. The `result` event carries the comparison summary once the comparison finishes. You can access the API on the app page or from the parent of a same-origin iframe. [Client API types and events](./src/services/doc-diff-pro.client.d.ts)

<a name="development-and-testing"></a>

## 🛠️ Development and Testing

Use the latest Node.js and pnpm releases, as in CI.

```bash
pnpm install
pnpm dev
```

Open the URL printed by Vite. To serve a local build, run `pnpm build && pnpm preview`. To try installation and offline use, run `VITE_PWA_MODE=enabled pnpm build && pnpm preview`.

### 🧪 Run checks

Before running browser tests, install the Playwright browsers with `pnpm exec playwright install chrome firefox webkit`. Add `--with-deps` on Linux.

| What to check                                          | Command                                                 |
| ------------------------------------------------------ | ------------------------------------------------------- |
| Formatting, lint, and types                            | `pnpm format:check && pnpm lint && pnpm typecheck`      |
| Unit tests                                             | `pnpm test` or `pnpm test:coverage`                     |
| Browsers and responsive layout                         | `pnpm test:e2e`                                         |
| Standard production build                              | `pnpm build && pnpm test:e2e:production`                |
| PWA installation eligibility, offline use, and updates | `VITE_PWA_MODE=enabled pnpm build && pnpm test:e2e:pwa` |

See the test documents and their expected differences in the [regression fixtures](./e2e/fixtures/README.md).

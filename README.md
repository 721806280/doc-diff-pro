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

## Quick Start

1. Open the [live demo](https://721806280.github.io/doc-diff-pro/) or [run the app locally](#development-and-testing).
2. Choose or drop the baseline document into A and the revised document into B. Select **Load sample** to try the built-in documents. Comparison starts when both files are ready.
3. Use the result bar, difference map, or previous and next buttons to review changes. On narrow screens, switch between A and B with the pane selector.
4. Open **Compare settings** to adjust the review level and rules. With **Difference ignore** enabled, you can ignore, restore, or batch-review similar changes in the current comparison.

| Action                               | Shortcut                                                      |
| ------------------------------------ | ------------------------------------------------------------- |
| Go to the next or previous change    | `Option+↑` / `Option+↓` on macOS, `Alt+↑` / `Alt+↓` elsewhere |
| Ignore or restore the current change | `I` when difference ignore is enabled                         |

DocDiff Pro accepts `.docx` files up to 25 MB each by default. Files are parsed, normalized, and compared on your device.

## Install and Work Offline

| Platform               | Install                                                                                                         | Uninstall                                                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop Chrome or Edge | Choose **Install app** beside **Load sample** when the browser offers it, or use the browser’s install menu.    | In Chrome, open the installed app’s menu and choose **Uninstall DocDiff Pro**. In Edge, open `edge://apps` and uninstall DocDiff Pro. |
| Android                | Use Chrome’s install option when available.                                                                     | Long-press the app icon and choose **Uninstall**, or use the system’s app settings.                                                   |
| iPhone or iPad         | In Safari, open **Share** and choose **Add to Home Screen**. Turn on **Open as Web App** if the option appears. | Long-press the app icon and use the system’s **Delete App** action.                                                                   |

### Prepare for offline use

Open DocDiff Pro from its installed icon while online. When offline files are ready, close and reopen the app. You can then compare local `.docx` files, view image differences, and load the bundled samples offline.

When an update is ready, finish the current review, close the app and its browser tabs, then reopen it.

### Clear app data

Choose **Also delete data from Chrome** when offered during uninstall, or clear the site’s data in your browser settings, to remove offline files and saved preferences. The app prepares offline files again the next time you visit while online.

## Review and Compare

- Import, replace, and swap documents. Cancel an import or comparison, or retry a canceled comparison with the files already loaded.
- Review additions, deletions, and modifications with synchronized scrolling and a difference map. Table hints flag inserted or missing rows, adjacent row splits, and cell-count mismatches. Recalculating the comparison clears its ignored differences.
- Compare embedded images with single or paired previews, linked or independent zoom, rotation, flips, reset, and a difference overlay. Native Word equations are rendered as MathML. Link destinations, superscripts, subscripts, and explicit inline breaks also participate in comparison.
- Choose English or Chinese, an accent color, and light, dark, or automatic appearance. Automatic appearance follows the system.

### Review levels and difference counts

Character mode, whitespace ignore, width normalization, the difference map, and synchronized scrolling are enabled by default. Enable layout filtering in Compare settings as needed. All three levels compare character sequences with `diff-match-patch` and adjust how changes are cleaned up and grouped.

- **Semantic** applies semantic cleanup to reduce fragmented changes and is intended for quick review.
- **Word** groups nearby changes into larger units for content checks.
- **Character** preserves finer changes for detailed proofreading.

The result bar counts structural groups. A group can contain several highlighted fragments.

- Adjacent paragraphs, list items, headings, and other body blocks are generally counted separately.
- Table rows are the main table review boundary. Changes across multiple cells in the same row generally count as one difference.
- A group containing both deletion and insertion is `Modified`. A group present on one side is `Deleted` or `Inserted`.

Similarity uses the edit distance of the normalized text.

```text
1 - edit distance / max(baseline text length, revised text length)
```

Similarity measures text characters. A link target, superscript, subscript, equation, or image can change while text similarity stays at 100%. Those changes still appear in the difference count and review previews.

### Text normalization

#### Ignore whitespace

Reduces whitespace noise introduced by layout, conversion, or structural changes.

- Extra line breaks or whitespace from merged paragraphs or list items.
- Layout spacing after clause or list numbering, such as `1.3.1. Access`.
- Whitespace in mixed CJK, Latin, and numeric text, such as `2025 年`, `A 座`, or `8 号`.
- Numeric whitespace in phone numbers, dates, or IDs, such as `010 59618935`.
- Local whitespace inside emails, domains, and URLs, such as `review. team@example. com`.
- Field-punctuation whitespace in CJK context, such as `邮箱： name@example.com`.

Ordinary spaces between English words, such as in `Example Corp`, remain significant by default.

#### Normalize full- and half-width characters

Treats full-width ASCII and half-width ASCII as equivalent, including letters, digits, and common symbols.

#### Layout filtering

DocDiff Pro separates layout text from body content before diffing.

- Native DOCX headers and footers are read during parsing, used as layout hints, listed in layout details, and removed from the displayed document body.
- With `Layout filter` enabled, converted body content matching header or footer hints is also excluded from comparison input.
- Page text such as `Page 1 of 5`, `P. iv of x`, `第1页/共5页`, `1/5`, or `页码：1` can be recognized.
- Repeated standalone notices such as `Confidential` or `内部资料 请勿外传` can be filtered. Other repeated text requires a native header or footer hint or a page marker.
- To protect body content, contact fragments such as phone numbers, email addresses, and contact names are only matched against page-marked candidates.
- Click the `Layout` count in the result bar to review details.

## Files and Privacy

- Documents are read with the browser File API and processed locally. The hosted demo is served by GitHub Pages.
- Imported documents, results, and ignored differences live in the current session. The browser saves language, appearance, and comparison settings in `localStorage`. The PWA cache contains the app and its bundled samples.
- When documents are loaded or parsing, the app asks the browser to show a confirmation before a page refresh or close.
- Third-party integrations manage how they obtain, transfer, or store the files they supply.

### Supported inputs and limits

- The input format is `.docx`. Text review uses the text stored in the document. Embedded scan images are compared as images.
- The runtime option `maxDocxSizeMb` controls the per-file limit. Processing time depends on the document’s complexity.
- Embedded images are compared using content fingerprints and visual features. Visual similarity estimates how closely the images match. Text embedded in an image participates as pixels.
- Unique unchanged images are checked for moves relative to aligned body text as well as image order. Repeated identical copies and positions inside extensively rewritten text can remain ambiguous.
- Image decoding and preview share limits of 40 million pixels and 32 MiB per image, and 160 million pixels per document, counted by distinct image content. When an image exceeds the limits or its dimensions cannot be verified, the app compares its bytes and shows a limitation notice in the pane. SVG budgets also include embedded raster and filter images. SVGs with relative dimensions, root styles, stylesheets, animations, or HTML subtrees retain byte comparison without a preview because their viewport or resources cannot be verified.
- DOCX-to-HTML fidelity depends on mammoth. The app preserves convertible paragraphs, lists, tables, and images, including supported paragraph and table alignment.
- Native Word equations are compared after conversion to MathML. Conversion notices identify legacy embedded equations, charts, and unsupported drawings.
- Use a modern browser with File API, Web Worker, and ES module support.
- The app shows an error and retry action on Worker timeouts or insufficient browser resources.
- Cancellation terminates the text worker, stops subsequent image batches, and discards stale results. A synchronous conversion segment already in progress finishes before the next cancellation checkpoint. Canceling a settings refresh keeps the previous result.

## Deployment

Publish `dist` to a static host. The default deployment path is `/doc-diff-pro/`. Set `VITE_BASE_PATH=/` for the root or use a path such as `/document-tools/` with leading and trailing slashes.

### Standard build

Use the standard build for a regular static site or a host that injects runtime configuration into the generated HTML.

```bash
VITE_BASE_PATH=/document-tools/ pnpm build
```

### Standalone PWA build

Publish the PWA build over HTTPS. For local preview, use localhost. Publish the complete `dist` together so the Service Worker can verify the entry page and assets against the same build. The GitHub Pages workflow enables PWA by default and checks the release artifact before deploying it.

```bash
VITE_BASE_PATH=/document-tools/ VITE_PWA_MODE=enabled pnpm build
```

### Retire a deployed PWA

Build with `VITE_PWA_MODE=retire` and deploy to the existing path. After the old app windows close, its `sw.js` unregisters the app’s Worker and removes its scoped caches. On GitHub Pages, set the repository Actions variable `DOC_DIFF_PWA_MODE` to `retire` and publish the new build through CI.

## Third-Party Integration

### Runtime configuration

Place the same-origin `runtime-config.js` beside the deployed `index.html` from a standard build. Add the synchronous script before the application entry module. These options belong to the deployment. User settings are saved in the browser.

```html
<script src="./runtime-config.js"></script>
```

```js
// runtime-config.js
window.__DOC_DIFF_CONFIG__ = {
  documentInput: 'external',
  showHeader: false,
  showSampleDocuments: false,
  showGithubLink: false,
  locale: 'en',
  maxDocxSizeMb: 40
};
```

| Option                | Default | Description                                                                                                       |
| --------------------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `documentInput`       | `local` | `local` uses browser file inputs. `external` uses the `window.DocDiffPro` API. `both` exposes both input methods. |
| `showHeader`          | `true`  | Controls the top toolbar.                                                                                         |
| `showSampleDocuments` | `true`  | Controls the bundled sample action.                                                                               |
| `showGithubLink`      | `true`  | Controls the author repository link in the toolbar.                                                               |
| `locale`              | `auto`  | Accepts `auto`, `zh-CN`, or `en`. `auto` prefers a saved locale before browser detection.                         |
| `maxDocxSizeMb`       | `25`    | Per-file size limit as a finite number greater than zero.                                                         |

### Load documents through the API

The host authenticates, validates, and retrieves each file, then passes browser `File` objects to the app. Use the `doc-diff-pro:ready` window event or the `ready` flag to detect readiness. Subscribe to events with `on()` and read state with `getState()`.

```js
// Register before mount, then subscribe before loading the documents.
window.addEventListener('doc-diff-pro:ready', () => {
  const api = window.DocDiffPro;
  api.on('result', ({ summary, meta }) => {
    console.log(meta?.bizId, summary.total, api.getState().hasResult);
  });
  api.on('error', ({ message, meta, side, phase }) => {
    console.warn(meta?.bizId, side, phase, message);
  });
  api.loadDocuments({ baseline: baselineFile, revised: revisedFile, meta: { bizId: 'contract-42' } }).catch((error) => {
    // Import failures also emit error. Canceling or replacing a request rejects with AbortError.
    if (error.name === 'AbortError') return;
    console.warn(error.message);
  });
});
```

`baseline` and `revised` can be supplied independently. Passing one side updates that pane. An optional `meta` (`{ bizId?, source? }`) travels with the call and is echoed back on `result` / `error` / `cleared` events for correlation. The API is installed in `external` and `both` modes and works on the same page or in a same-origin iframe. For cross-origin iframes, implement a `postMessage` adapter in the host with explicit origin validation.

`loadDocuments()` resolves to `{ sequence }` after successful import. The `result` event reports comparison completion. Validation or parse failure rejects the promise and emits `error` with the request's `meta`, `phase: 'import'`, and `side: 'A' | 'B'` when a pane is known. Canceled or superseded imports reject with `AbortError` without an error event. `getState()` returns `{ ready, comparing, hasDocuments, hasResult, error }` and includes pane import errors. A `result` callback sees committed results with `comparing: false` and `hasResult: true`, including empty-body documents.

Use `showGithubLink` to control the visibility of the author repository link. Setting `showHeader: false` hides the entire toolbar, including comparison settings and UI preference controls.

## Development and Testing

Use the latest Node.js and pnpm, matching the versions selected by CI.

```bash
pnpm install
pnpm dev
```

Use `pnpm build` followed by `pnpm preview` to preview a standard build. To preview installation and offline use, build with `VITE_PWA_MODE=enabled pnpm build` before starting preview.

### Regression commands

Browser tests require Chrome, Firefox, or WebKit depending on the selected suite. Install the engines with `pnpm exec playwright install chrome firefox webkit`. Add `--with-deps` on Linux.

| Command                                                            | Coverage                                                                                                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`, `pnpm lint`, `pnpm typecheck`                 | Formatting, lint, and TypeScript. Run `pnpm format` to apply Prettier.                                                                                  |
| `pnpm test` or `pnpm test:coverage`                                | Unit tests. CI enforces coverage thresholds.                                                                                                            |
| `pnpm test:e2e`                                                    | Development regression on Chrome, Firefox, WebKit, and mobile layouts. Add `--project=desktop` for desktop Chrome only.                                 |
| `pnpm build` followed by `pnpm test:e2e:production`                | Production smoke tests on Chrome and WebKit, including runtime configuration, the bundled Worker, samples, and image overlays under the production CSP. |
| `VITE_PWA_MODE=enabled pnpm build` followed by `pnpm test:e2e:pwa` | Chrome checks for install eligibility, offline startup and comparison, updates, and recovery after clearing site data.                                  |

The development suite serves source modules on port 5173. Production smoke tests use port 4173. Browser results are stored in separate directories under `test-results/`.

### CI and samples

Pull requests run verification and browser tests. Pushes to `main` and manual full runs on `main` can deploy after both jobs pass. Pages publishes the checked build artifact. `build-info.json` records its version and commit. CI uploads available browser reports and traces for diagnosis.

For a focused Linux WebKit investigation, run CI with `e2e_scope=webkit-diagnostics`. It checks server shutdown, keyboard focus, and scroll synchronization on desktop and mobile WebKit. This run is for diagnostics and publishes test reports. The full workflow handles builds and deployment.

The sample documents are versions of a software-services procurement contract. They include an unchanged service workflow, a payment plan revised from RMB 1 million to RMB 1.2 million, a removed acceptance rule, and a new data-incident response obligation. The high-resolution charts include labels, units, and clause references. Rebuild them with `python3 scripts/build_sample_images.py` after installing dependencies and Chrome.

The regression suite uses generated OOXML fixtures with documented expected changes. Testing Word exports and native mobile installation requires the relevant editors and devices. [Regression fixtures](./e2e/fixtures/README.md)

To skip the repository-wide formatting commit in `git blame`, run `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

## Implementation Notes

- DOCX conversion uses the npm alias `mammoth@npm:@xm721806280/mammoth`. DOMPurify sanitizes the generated HTML. Dependency versions are recorded in `package.json` and `pnpm-lock.yaml`.
- Headers and footers are parsed with the document, converted into layout hints, and excluded from the displayed body.
- Text differences are computed by diff-match-patch in a Web Worker with a timeout for long-running requests.
- Environments without Worker support can fall back to the main thread after a text-size safety check.
- Text mapping, whitespace collapsing, and normalization rules live in `src/utils/documentText.ts`.
- Structural difference grouping lives in `src/utils/diffGroupStructure.ts`.
- Layout noise detection lives in `src/utils/layoutNoise.ts`.
- Table structure diagnosis lives in `src/utils/tableStructureHint.ts`.
- Difference ignore behavior and similar-difference scoring live in `src/utils/diffReview.ts`.
- `useComparisonLayout` builds the difference index before paint and only remeasures geometry on resize. `usePaneScrollSync` owns the driving pane and scroll feedback guard. Its methods let layout and navigation coordinate.
- Image zoom, pan, orientation, and linked-view calculations live in `src/utils/imageViewport.ts` as pure functions. `useImagePreviewViews` owns viewport state and transient zoom feedback. `useImageDifference` owns overlay cancellation and error diagnostics. `ImagePreviewModal` handles DOM input, image loading, and rendering.
- `useAnimationFrameRef` and `useTimeoutRef` manage cancellable UI work. Clearing a view cancels obsolete work, and navigation explicitly schedules its next measurement.
- `AppErrorBoundary` catches render failures and replaces the blank page with a localized notice and a start-over action. Documents are held in memory only, so they must be loaded again afterwards.
- Theme tokens live in `src/utils/themeColor.ts`, and interface strings live in `src/i18n/`.
- `scripts/pwa/` builds the manifest, install icons, and versioned offline asset list. `src/services/pwa.ts` coordinates install prompts and the current window’s offline status.

## License

Released under the [MIT License](./LICENSE).

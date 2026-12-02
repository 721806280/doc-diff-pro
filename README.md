<div align="center">
   <p align="center">
      <a href="https://721806280.github.io/doc-diff-pro/">
         <img src="favicon.svg" alt="DocDiff Pro logo" width="96" height="96">
      </a>
   </p>
   <p align="center">
      <img src="https://img.shields.io/badge/React-19-61dafb?logo=react&amp;logoColor=white" alt="React">
      <img src="https://img.shields.io/badge/Vite-8.0-646CFF?logo=vite&amp;logoColor=white" alt="Vite">
      <img src="https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript">
      <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License">
   </p>
   <div align="center">
      <a href="https://721806280.github.io/doc-diff-pro/">
         <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&amp;weight=600&amp;size=28&amp;pause=1000&amp;repeat=false&amp;random=false&amp;center=true&amp;vCenter=true&amp;width=620&amp;height=56&amp;lines=DocDiff+Pro+-+Browser+DOCX+Compare" alt="DocDiff Pro - Browser DOCX Compare">
      </a>
   </div>
   <p align="center">
      <a href="https://721806280.github.io/doc-diff-pro/">Live Demo</a>
      ·
      <a href="./README.zh-CN.md">中文说明</a>
      ·
      <a href="./LICENSE">MIT License</a>
   </p>
</div>

## 🌐 Overview

`DocDiff Pro` is a browser-first `.docx` comparison tool for document review, proofreading, and version checks. Upload a baseline document and a revised document to see added, deleted, and modified content side by side.

Document parsing, text normalization, diffing, and highlighting run in the browser. The app does not require a backend comparison service and does not proactively upload your documents to a server.

## ✨ Features

- 📥 Side-by-side baseline (A) and revised (B) inputs with drag-and-drop, replacement, document swapping, and bundled samples.
- ⏳ Processing stages with import/comparison cancellation; retry a canceled comparison using the loaded documents.
- 🔍 Semantic, word, and character review levels that adjust diff cleanup and grouping behavior.
- 📊 Similarity plus inserted, deleted, and modified counts, with difference navigation and a difference map.
- 🙈 Temporary difference ignore actions, an ignored-difference list, restore controls, and batch handling for similar differences.
- 🧹 Whitespace handling, full-/half-width normalization, and layout filtering for headers, footers, page numbers, and repeated layout text.
- 📋 Table structure hints for inserted or missing rows, adjacent row splits, and mismatched cell counts.
- 🔗 Synchronized scrolling and a narrow-screen switch between the baseline and revised panes.
- 🖼️ Embedded image comparison with adaptive single/paired previews, linked or independent zoom, rotation, flips, reset, and visual similarity details.
- 🧮 Native Word equations are rendered as MathML and compared; document conversion preserves supported paragraph and table alignment.
- 🔗 Link destinations, superscripts, subscripts, and explicit inline breaks participate in comparison.
- 🎨 English and Chinese UI, theme presets, and light, dark, or automatic appearance. Appearance follows the system by default, and preferences are saved locally.
- 🔌 Runtime deployment configuration and browser `File` input for embedding in third-party systems.

## ⚡ Quick Start

1. Open the [live demo](https://721806280.github.io/doc-diff-pro/) or run the app locally.
2. Upload or drop a baseline and revised document, or select the bundled sample. Comparison starts automatically when both documents are ready.
3. Adjust the review level and normalization rules as needed. Character mode, whitespace ignore, width normalization, the difference map, and synchronized scrolling are enabled by default; layout filtering is off.
4. Review changes through the result bar, difference map, or previous/next buttons. Use `Option+↑` and `Option+↓` on macOS or `Alt+↑` and `Alt+↓` on Windows and Linux.
5. After enabling `Difference ignore`, click a difference to ignore or restore it, or press `I` to toggle the current difference. Ignore state belongs to the current comparison and is cleared when the comparison is recalculated.

The bundled samples are two versions of a software-services procurement contract. Figures sit beside the clauses they explain: an unchanged service workflow, a payment plan revised from RMB 1 million to RMB 1.2 million, a removed acceptance rule, and a newly added data-incident response obligation. The diagrams include labels, units, and clause references, with high-resolution images for enlarged previews. Rebuild them from the contract data with `python3 scripts/build_sample_images.py` after installing the project dependencies and Chrome.

## 🔍 Review Levels and Difference Counting

All three levels compare character sequences through `diff-match-patch`. They do not use an NLP semantic model or strict natural-language tokenization:

- **Semantic** applies semantic cleanup to reduce fragmented changes and is intended for quick review.
- **Word** groups nearby changes more aggressively for content checks; it is not a strict word-token mode.
- **Character** preserves finer changes for detailed proofreading.

The number of highlighted fragments may differ from the difference count in the result bar. After text diffing, changes are organized into structural review units:

- Adjacent paragraphs, list items, headings, and other body blocks are generally counted separately.
- Table rows are the main table review boundary; changes across multiple cells in the same row are generally counted as one difference.
- A group containing both deletion and insertion is `Modified`; a group present on only one side is `Deleted` or `Inserted`.

Similarity is computed from the edit distance of the currently normalized text:

```text
1 - edit distance / max(baseline text length, revised text length)
```

Similarity measures text characters. A link target, script, equation, or image can change while text similarity stays at 100%; those changes still appear in the difference count and review previews.

## 🧹 Text Normalization

### ↔️ Ignore Whitespace

Reduces whitespace noise introduced by layout, conversion, or structural changes. Current handling includes:

- Extra line breaks or whitespace from merged paragraphs or list items.
- Layout spacing after clause or list numbering, such as `1.3.1. Access`.
- Whitespace in mixed CJK, Latin, and numeric text, such as `2025 年`, `A 座`, or `8 号`.
- Numeric whitespace in phone numbers, dates, or IDs, such as `010 59618935`.
- Local whitespace inside emails, domains, and URLs, such as `review. team@example. com`.
- Field-punctuation whitespace in CJK context, such as `邮箱： name@example.com`.

Ordinary spaces between English words are not ignored by default, such as in `Example Corp`, so real differences in English prose are not hidden.

### 📏 Normalize Full-/Half-Width

Treats full-width ASCII and half-width ASCII as equivalent, including letters, digits, and common symbols.

### 🧾 Layout Filtering

DocDiff Pro separates layout text from body content before diffing:

- Native DOCX headers and footers are read during parsing, used as layout hints, listed in layout details, and removed from the displayed document body.
- With `Layout filter` enabled, converted body content matching header or footer hints is also excluded from comparison input.
- Page text such as `Page 1 of 5`, `P. iv of x`, `第1页/共5页`, `1/5`, or `页码：1` can be recognized.
- Repeated standalone notices such as `Confidential` or `内部资料 请勿外传` can be filtered. Other repeated text needs a native header/footer hint or page marker; a confidentiality keyword or contact field alone does not remove a body clause.
- To protect body content, contact fragments such as phone numbers, email addresses, and contact names are only matched against page-marked candidates.
- Click the `Layout` count in the result bar to review details.

## 🔒 Privacy

- Documents are read through the browser File API, then parsed and compared locally; the hosted demo is a static GitHub Pages site.
- The app writes only UI language, theme, and comparison settings to `localStorage`. Uploaded documents, difference content, and ignore state are not persisted.
- The browser asks for confirmation before closing or refreshing a page with an active document session.
- How a third-party integration obtains, transfers, or stores supplied files is outside the app's control.

## 📌 Supported Inputs and Limits

- Only `.docx` files are supported. `.doc`, `.pdf`, scanned documents, and OCR workflows are not supported.
- Each file is limited to 25 MB by default, configurable at runtime. This is an upload validation limit, not a guarantee that every complex document will complete in the same amount of time.
- Embedded images are compared using content fingerprints and visual features. Visual similarity is an estimate, not the percentage of edited area; image text is not OCR-processed.
- Unique unchanged images are checked for moves relative to aligned body text as well as image order. Repeated identical copies and positions inside extensively rewritten text can remain ambiguous.
- Image decoding and preview share limits of 40 million pixels and 32 MiB per image, and 160 million pixels per document, counted by distinct image content. Oversized or unverifiable images retain byte comparison but have no loadable preview source; the pane explains the limitation. SVG budgets also include embedded raster and filter images. SVGs with relative dimensions, root styles, stylesheets, animations, or HTML subtrees retain byte comparison without a preview because their viewport or resources cannot be verified.
- DOCX-to-HTML fidelity depends on mammoth. The app preserves convertible paragraphs, lists, tables, and images where possible, but complex Word layouts may not match Microsoft Word.
- Native Word equations are compared after conversion to MathML. Legacy embedded equation objects, charts, and unsupported drawings may still be unavailable; conversion notices identify these limitations.
- A modern browser with File API, Web Worker, and ES module support is required. Internet Explorer is not supported.
- A worker timeout or insufficient browser resources can cause comparison to fail; the UI keeps the error and provides a retry action.
- Cancellation terminates the text worker, stops subsequent image batches, and discards stale results. A synchronous conversion segment already in progress finishes before the next cancellation checkpoint. Canceling a settings refresh keeps the previous result.

## 🔌 Third-Party Integration

Deployments can inject runtime configuration before the application entry module runs. The production CSP allows same-origin scripts. Place the configuration in `runtime-config.js` beside the deployed `index.html`, and add this synchronous script before the application entry module. Deployment configuration remains separate from comparison settings saved in the browser.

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

| Option                | Default | Description                                                                                                                                                                 |
| --------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `documentInput`       | `local` | `local` shows browser file inputs; `external` disables local upload and enables the `window.DocDiffPro` API; `both` keeps local upload enabled while also exposing the API. |
| `showHeader`          | `true`  | Controls the top toolbar.                                                                                                                                                   |
| `showSampleDocuments` | `true`  | Controls the bundled sample action.                                                                                                                                         |
| `showGithubLink`      | `true`  | Controls the author repository link in the toolbar.                                                                                                                         |
| `locale`              | `auto`  | Accepts `auto`, `zh-CN`, or `en`. `auto` prefers a saved locale before browser detection.                                                                                   |
| `maxDocxSizeMb`       | `25`    | Per-file size limit; it must be a finite number greater than zero.                                                                                                          |

`documentInput: 'external'` does not accept URLs. The integrating system must handle authentication, source validation, and file retrieval, then pass browser `File` objects to the mounted app. The API exposes a `ready` flag plus a `doc-diff-pro:ready` window event so integrators no longer need to poll, lifecycle/comparison subscriptions via `on()`, and `getState()`:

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
    // Import failures also emit error; cancellations/supersessions reject with AbortError.
    if (error.name === 'AbortError') return;
    console.warn(error.message);
  });
});
```

`baseline` and `revised` may be supplied independently — passing one side updates only that pane without blocking on the other. An optional `meta` (`{ bizId?, source? }`) travels with the call and is echoed back on `result` / `error` / `cleared` events for correlation. The API is installed in `external` and `both` modes and works on the same page or in a same-origin iframe. Cross-origin iframes require an integration-owned `postMessage` adapter with explicit origin validation; the app does not expose an unrestricted message listener.

`loadDocuments()` resolves to `{ sequence }` after successful import; comparison completion is reported by `result`. Validation or parse failure rejects the promise and emits `error` with the request's `meta`, `phase: 'import'`, and `side: 'A' | 'B'` when a pane is known. Canceled or superseded imports reject with `AbortError` without an error event. `getState()` returns `{ ready, comparing, hasDocuments, hasResult, error }` and includes pane import errors. A `result` callback sees committed results with `comparing: false` and `hasResult: true`, including empty-body documents.

The GitHub entry always points to the author's repository and cannot be replaced at runtime; only its visibility is configurable. Setting `showHeader: false` hides the entire toolbar, including comparison settings and UI preference controls.

The default build path is `/doc-diff-pro/`. Set `VITE_BASE_PATH` with leading and trailing slashes when building for another subpath:

```bash
VITE_BASE_PATH=/document-tools/ pnpm build
```

## 🛠️ Local Development

Use the latest Node.js and pnpm. CI also uses `latest` for both tools.

```bash
pnpm install
pnpm dev
```

Common checks:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
pnpm test:e2e:production
```

Install the browser test engines with `pnpm exec playwright install chrome firefox webkit` (add `--with-deps` on Linux). E2E runs cover Chrome, Firefox, WebKit and mobile layouts in Chrome/WebKit; use `--project=desktop` for a quick Chrome run. The [regression fixtures](./e2e/fixtures/README.md) document their source and expected changes. They are generated OOXML packages; real editor exports and physical phones still require separate validation.

After `pnpm build`, `pnpm test:e2e:production` serves `dist` on port 4173 and checks imports, the bundled Worker, sample paths, and image overlays under the production CSP in Chrome and WebKit. It uses a separate configuration and report folder; the development suite still exercises source modules on port 5173. CI requires both suites before deployment.

`pnpm format` rewrites files with Prettier. CI runs these checks on every pull request, with coverage thresholds for unit tests. Pushes to `main` and manual CI runs on `main` deploy only after both verification and browser tests pass. Pages publishes the build artifact from that same run; `build-info.json` records its version and commit.

For a short Linux WebKit investigation, run the CI workflow manually with `e2e_scope=webkit-diagnostics`. This mode checks server shutdown with one small test, then runs the keyboard-focus and scroll-sync regressions on desktop and mobile WebKit. It skips the build and never deploys; pushes and pull requests still run the full suite. Reports and raw traces are uploaded even after a failure or cancellation, and time limits bound both tests and job cleanup.

Formatting was applied to the whole repository in a single commit. Run this once so `git blame` skips it:

```bash
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

Preview the completed build locally:

```bash
pnpm preview
```

## 🔧 How It Works

- 📦 DOCX conversion uses the npm alias `mammoth@npm:@xm721806280/mammoth`; generated HTML is sanitized with DOMPurify. Dependency versions are recorded in `package.json` and `pnpm-lock.yaml`.
- 🧾 Headers and footers are parsed with the document, converted into layout hints, and excluded from the displayed body.
- 🧮 Text differences are computed by diff-match-patch in a Web Worker; long-running requests time out.
- 🧯 Environments without Worker support can fall back to the main thread after a text-size safety check.
- 🧱 Text mapping, whitespace collapsing, and normalization rules live in `src/utils/documentText.ts`.
- 🧭 Structural difference grouping lives in `src/utils/diffGroupStructure.ts`.
- 🧹 Layout noise detection lives in `src/utils/layoutNoise.ts`.
- 📋 Table structure diagnosis lives in `src/utils/tableStructureHint.ts`.
- 🙈 Difference ignore behavior and similar-difference scoring live in `src/utils/diffReview.ts`.
- 🪟 `useComparisonLayout` builds the difference index before paint and only remeasures geometry on resize. `usePaneScrollSync` owns the driving pane and scroll feedback guard; layout and navigation call its methods without sharing mutable scroll state.
- 🖼️ Image zoom, pan, orientation, and linked-view calculations live in `src/utils/imageViewport.ts` as pure functions. `useImagePreviewViews` owns viewport state and transient zoom feedback; `useImageDifference` owns overlay cancellation and error diagnostics. `ImagePreviewModal` handles DOM input, image loading, and rendering.
- ⏱️ `useAnimationFrameRef` and `useTimeoutRef` manage cancellable UI work. Clearing a view cancels obsolete work, and navigation explicitly schedules its next measurement.
- 🛟 `AppErrorBoundary` catches render failures and replaces the blank page with a localized notice and a start-over action. Documents are held in memory only, so they must be loaded again afterwards.
- 🎨 Theme tokens live in `src/utils/themeColor.ts`, and interface strings live in `src/i18n/`.

## 📜 License

Released under the [MIT License](./LICENSE).

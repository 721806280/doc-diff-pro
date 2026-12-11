<p align="center">
  <a href="https://721806280.github.io/doc-diff-pro/">
    <img src="./favicon.svg" alt="DocDiff Pro logo" width="88" height="88">
  </a>
</p>

<h1 align="center">DocDiff Pro</h1>

<p align="center">在浏览器中比对两份 .docx 的文字、图片和公式，文档在当前设备处理。</p>

<p align="center">
  <a href="https://721806280.github.io/doc-diff-pro/"><strong>在线体验</strong></a>
  ·
  <a href="./README.md">English README</a>
  ·
  <a href="./LICENSE">MIT License</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61dafb?logo=react&amp;logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&amp;logoColor=white" alt="Vite 8">
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript 6">
</p>

<p align="center">
  <a href="#快速开始">快速开始</a>
  ·
  <a href="#安装与离线">安装与离线</a>
  ·
  <a href="#部署">部署</a>
  ·
  <a href="#第三方接入">第三方接入</a>
  ·
  <a href="#开发与测试">开发与测试</a>
</p>

<a name="快速开始"></a>

## 🚀 快速开始

1. 点击「加载示例」，先用两份内置文档试一次比对。[打开在线体验](https://721806280.github.io/doc-diff-pro/)
2. 比对自己的文档时，将原版 `.docx` 拖到 **A**、修订版拖到 **B**，也可以点击面板选择文件。每份文件默认最多 **25 MB**，两份都载入后会自动比对。
3. 用结果栏逐处查看，或点差异地图跳到对应位置。窄屏上可点 A 或 B 切换文档。

| 操作               | 快捷键                                 |
| ------------------ | -------------------------------------- |
| 上一处或下一处差异 | `Alt+↑` / `Alt+↓`（macOS 用 `Option`） |
| 忽略或恢复当前差异 | 开启「差异忽略」后按 `I`               |

### 🔎 审阅差异

- 在「比对设置」中，选语义级快速浏览、词组级核对改动，或字符级逐字校对。比对规则支持忽略空白、统一全半角，也可过滤混入正文的页码等版面文字。
- 用同步滚动对照两份文档，留意表格里的结构标记。开启「差异忽略」可跳过已经确认的差异，也可以批量处理相似改动。
- 打开图片预览可并排放大、旋转或叠加查看。文档里的扫描页按图片比对。

原生 Word 公式和链接目标也参与比对。文本相似度按归一化后的文字计算，因此即使显示 100%，结果中也可能有图片、公式或链接改动。

工具栏提供中英文切换，以及日间、夜间和跟随系统三种外观。

<a name="安装与离线"></a>

## 📲 安装与离线

在线体验支持通过浏览器安装。

- 在桌面版 **Chrome 或 Edge** 中，使用地址栏的安装图标或浏览器菜单中的安装入口。卸载时，Chrome 使用应用本身的菜单，Edge 打开 `edge://apps`。
- 在 **Android** 上，从 Chrome 菜单安装。要卸载，长按应用图标并选择「卸载」，或使用系统应用设置。
- 在 **iPhone 或 iPad** 上，从 Safari 选择「分享」→「添加到主屏幕」。如有「作为网页 App 打开」选项，请启用。卸载时长按图标并选择「删除 App」。

### 📴 断网也能比对

在准备离线使用的浏览器或已安装应用中，先联网打开一次 DocDiff Pro。Service Worker 会缓存界面、比对程序和内置示例。缓存完成后，断网也能重新打开应用，文档的解析和比对仍由本机浏览器完成。

> 🔒 文档、比对结果和忽略状态只保留在当前会话。清除浏览器的站点数据可一并移除离线缓存和已保存的偏好。

看到「新版已就绪」后，结束手头的比对，关闭 DocDiff Pro 的所有窗口和标签页，再打开即可更新。

<a name="部署"></a>

## 📦 部署

先运行 `pnpm install`，再选择构建方式，将生成的 `dist` 目录发布到静态站点。

| 构建方式     | 命令                               |
| ------------ | ---------------------------------- |
| 普通静态站点 | `pnpm build`                       |
| 可安装的 PWA | `VITE_PWA_MODE=enabled pnpm build` |

默认部署路径是 `/doc-diff-pro/`。部署到站点根目录时，在构建命令前加 `VITE_BASE_PATH=/`。部署到子目录时用 `VITE_BASE_PATH=/document-tools/` 这类首尾带斜杠的路径。

PWA 通过 HTTPS 发布，可在 localhost 预览。请整体发布同一次构建生成的 `dist`，让浏览器缓存同一版本的文件。本仓库的 GitHub Pages 流程默认启用 PWA。

要停用已部署的 PWA，用 `VITE_PWA_MODE=retire` 构建并发布到原路径。旧窗口关闭后，Service Worker 会清理此部署的离线缓存并注销。使用 GitHub Pages 时，可将 Actions 变量 `DOC_DIFF_PWA_MODE` 设为 `retire`。

<a name="第三方接入"></a>

## 🔌 第三方接入

将同源的 `runtime-config.js` 放在普通构建生成的 `index.html` 同级目录，然后在应用入口模块前引入。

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

设为 `documentInput: 'both'` 可同时保留文件选择入口和 API。用 `maxDocxSizeMb` 调整单个文件的大小上限。[配置项与默认值](./src/config/deploymentConfig.ts)

等 `doc-diff-pro:ready` 触发，或确认 `window.DocDiffPro?.ready` 为 `true` 后，再运行以下代码。调用 `compareDocuments` 时传入两个浏览器 `File` 对象。

```js
const api = window.DocDiffPro;
api.on('result', ({ summary }) => console.log(summary.total));

function compareDocuments(baseline, revised) {
  return api.loadDocuments({ baseline, revised });
}
```

用 `await` 等待 `loadDocuments()`，导入成功后可拿到 `{ sequence }`。比对摘要通过 `result` 事件返回。可在应用页面访问 API，也可从父页面访问同源 iframe 内的 API。[接入 API 类型与事件](./src/services/doc-diff-pro.client.d.ts)

<a name="开发与测试"></a>

## 🛠️ 开发与测试

使用与 CI 一致的最新版 Node.js 和 pnpm。

```bash
pnpm install
pnpm dev
```

打开 Vite 输出的地址即可开始开发。用 `pnpm build && pnpm preview` 预览普通构建。要体验安装和离线比对，用 `VITE_PWA_MODE=enabled pnpm build && pnpm preview`。

### 🧪 运行检查

运行浏览器测试前，用 `pnpm exec playwright install chrome firefox webkit` 安装测试浏览器。Linux 上加 `--with-deps`。

| 检查内容                     | 命令                                                    |
| ---------------------------- | ------------------------------------------------------- |
| 格式、Lint 和类型            | `pnpm format:check && pnpm lint && pnpm typecheck`      |
| 单元测试                     | `pnpm test` 或 `pnpm test:coverage`                     |
| 浏览器与响应式布局           | `pnpm test:e2e`                                         |
| 普通生产构建                 | `pnpm build && pnpm test:e2e:production`                |
| PWA 安装资格、离线使用与更新 | `VITE_PWA_MODE=enabled pnpm build && pnpm test:e2e:pwa` |

测试文档和预期差异见[回归样本](./e2e/fixtures/README.md)。

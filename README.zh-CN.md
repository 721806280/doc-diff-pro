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

## 快速开始

1. 打开[在线体验](https://721806280.github.io/doc-diff-pro/)，也可以[在本地运行项目](#开发与测试)。
2. 选择或拖入基准文档到 A，修订文档到 B。想先试用可点击「加载示例」。两份文档就绪后会自动开始比对。
3. 用结果栏、差异地图或「上一处／下一处」逐项审阅。窄屏上用文档切换控件在 A 和 B 之间切换。
4. 打开「比对设置」调整粒度和规则。开启「差异忽略」后，可忽略、恢复差异，或批量处理当前比对中的相似差异。

| 操作                   | 快捷键                                                                  |
| ---------------------- | ----------------------------------------------------------------------- |
| 跳转上一处或下一处差异 | macOS 用 `Option+↑` / `Option+↓`，Windows 和 Linux 用 `Alt+↑` / `Alt+↓` |
| 忽略或恢复当前差异     | 开启「差异忽略」后按 `I`                                                |

DocDiff Pro 支持 `.docx` 文件，单个文件默认上限为 25 MB。文档解析、归一化和比对都在当前设备上完成。

## 安装与离线

| 平台                | 安装                                                                                 | 卸载                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| 桌面 Chrome 或 Edge | 浏览器提供安装时，点击「加载示例」旁的「安装应用」，也可使用浏览器菜单中的安装入口。 | Chrome 在已安装应用的菜单中选择「卸载 DocDiff Pro」。Edge 打开 `edge://apps` 后卸载。 |
| Android             | 使用 Chrome 菜单中的安装入口。                                                       | 长按应用图标选择「卸载」，也可从系统应用设置卸载。                                    |
| iPhone 或 iPad      | 在 Safari 的分享菜单选择「添加到主屏幕」。如果出现「作为网页 App 打开」，请启用。    | 长按应用图标，使用系统的「删除 App」操作。                                            |

### 准备离线使用

从安装后的图标联网打开 DocDiff Pro。等离线资源准备完成后，关闭并重新打开应用。之后断网也可以导入本地 `.docx`、查看图片差异或加载内置示例。

看到新版就绪提示时，先结束当前审阅，关闭应用及其浏览器标签页，再打开即可更新。

### 清除应用数据

Chrome 卸载时可勾选「同时删除 Chrome 中的数据」，也可从浏览器设置清除站点数据。这会移除离线资源和本机偏好。下次联网打开页面时，应用会重新准备离线资源。

## 比对与审阅

- 支持导入、替换和交换文档。可以取消导入或比对，并使用已载入的文档重试比对。
- 通过同步滚动和差异地图审阅新增、删除和修改。表格提示标出插入行、缺失行、相邻行拆分和单元格数差异。重新比对会清空忽略状态。
- 图片支持单图或双图预览、联动或独立缩放、旋转、翻转、还原和差异叠加。原生 Word 公式以 MathML 展示，链接目标、上下标和显式行内换行也参与比对。
- 提供中英文界面、主题色以及日间、夜间和自动外观。自动外观跟随系统。

### 比对粒度与差异计数

默认使用字符级比对，启用忽略空白、统一全半角、差异地图和同步滚动。可在比对设置中按需开启版面过滤。三种粒度均通过 `diff-match-patch` 比较字符序列，区别在于差异的清理和分组方式。

- **语义级** 使用语义清理规则减少零碎片段，适合快速审阅。
- **词组级** 将相近变化合并成较大的差异组，适合核对内容。
- **字符级** 尽量保持细粒度变化，适合逐字符校对。

结果栏按文档结构统计差异组，每组可包含多个高亮片段。

- 相邻段落、列表项、标题等正文块通常分别计数。
- 表格以行为主要审阅边界。同一行内多个单元格的变化通常计为一个差异。
- 同一组中同时存在删除和新增时计为“修改”，只存在一侧时计为“删除”或“新增”。

相似度根据当前归一化文本的编辑距离计算。

```text
1 - 编辑距离 / max(基准文本长度, 修订文本长度)
```

相似度只衡量文本字符。链接目标、上下标、公式或图片发生变化时，文本相似度可能仍为 100%。这些变化会出现在差异计数和审阅预览中。

### 文本归一化

#### 忽略空白

用于减少排版、转换或结构变化造成的空白干扰。

- 段落或列表项合并造成的多余换行或空白。
- 条款、列表编号后的版式空白，例如 `1.3.1. 访问`。
- 中文、英文、数字混排中的空白，例如 `2025 年`、`A 座`、`8 号`。
- 电话、日期、编号中的数字空白，例如 `010 59618935`。
- 邮箱、域名和 URL 中的局部空白，例如 `review. team@example. com`。
- 中文上下文中的字段标点空白，例如 `邮箱： name@example.com`。

普通英文词间空格默认参与比对，例如 `Example Corp` 中的空格。

#### 统一全半角

用于统一全角 ASCII 与半角 ASCII 的差异，包括全角字母、数字和常见符号。

#### 版面过滤

DocDiff Pro 会在正式比对前把版面内容和正文内容分离。

- 原生 DOCX 页眉页脚会在解析时读取，用作版面线索、列入版面明细，并从展示正文中移除。
- 开启“版面过滤”后，正文中命中页眉页脚线索的转换内容也会从比对输入中排除。
- 可识别 `第1页/共5页`、`1/5`、`Page 1 of 5`、`P. iv of x`、`页码：1` 等页码文本。
- 可过滤重复的独立提示，例如“内部资料 请勿外传”或 `Confidential`。其他重复文字需有原生页眉页脚线索或页码特征。
- 为避免误删正文，电话、邮箱、联系人等片段线索只用于带页码特征的候选文本。
- 结果栏中的“版面干扰”数量可点击查看明细。

## 文件与隐私

- 文档通过浏览器 File API 读取并在当前设备处理，在线体验由 GitHub Pages 提供静态站点。
- 导入的文档、比对结果和忽略状态仅存在于当前会话。语言、外观和比对设置保存在 `localStorage`。PWA 缓存包含应用和内置示例。
- 文档载入或解析期间，应用会请求浏览器在关闭或刷新页面前提示确认。
- 第三方接入方负责所提供文件的获取、传输和存储。

### 支持范围与限制

- 输入格式为 `.docx`。文字审阅基于文档中的文本，文档内的扫描图像按图片比对。
- 运行时配置 `maxDocxSizeMb` 控制单个文件的大小上限。处理时长取决于文档复杂度。
- 通过内容指纹和视觉特征比对内嵌图片。视觉相似度估算两张图的匹配程度。图片中的文字按像素比对。
- 唯一且字节相同的图片还会结合对齐后的正文位置检测移动。重复的相同图片，以及位于大段改写文本中的图片位置，可能无法确定。
- 图片解码和预览共用资源限制。单图最多 4000 万像素、32 MiB，每份文档累计最多 1.6 亿像素，按不同图片内容计量。超出限额或尺寸无法验证时，应用按字节比较并在面板说明预览限制。SVG 的内嵌位图和滤镜图片也计入额度。使用相对尺寸、根节点样式、样式表、动画或 HTML 子内容的 SVG 无法可靠核算视口或资源，只保留字节比较。
- DOCX 到 HTML 的转换效果取决于 mammoth。应用会尽量保留可转换的段落、列表、表格和图片，以及支持的段落和表格对齐方式。
- 原生 Word 公式转换为 MathML 后参与比对。旧式嵌入公式对象、图表和不支持的绘图仍可能无法展示，转换提示会说明这些限制。
- 请使用支持 File API、Web Worker 和 ES module 的现代浏览器。
- Worker 比对超时或浏览器资源不足时，比对可能失败，界面会保留错误提示和重试入口。
- 取消会终止正文 Worker、停止后续图片批次并丢弃旧结果。已开始的同步转换片段执行到下一个检查点时退出。取消设置重算时保留上次结果。

## 部署

将 `dist` 发布到静态站点。默认部署路径是 `/doc-diff-pro/`。站点根路径可用 `VITE_BASE_PATH=/`，自定义路径请以斜杠开头和结尾，例如 `/document-tools/`。

### 普通构建

普通静态站点和需要在生成的 HTML 中注入运行时配置的接入部署使用此构建方式。

```bash
VITE_BASE_PATH=/document-tools/ pnpm build
```

### 独立 PWA 构建

通过 HTTPS 发布 PWA，本地预览可使用 localhost。请整体发布同一次构建的 `dist`，Service Worker 会按内容校验入口页和资源。GitHub Pages 的发布流程默认开启 PWA，并在部署前验收发布产物。

```bash
VITE_BASE_PATH=/document-tools/ VITE_PWA_MODE=enabled pnpm build
```

### 停用已部署的 PWA

使用 `VITE_PWA_MODE=retire` 构建并发布到原部署路径。旧窗口关闭后，该版本的 `sw.js` 会注销应用的 Worker，并清理该路径下的 PWA 缓存。GitHub Pages 可将仓库 Actions 变量 `DOC_DIFF_PWA_MODE` 设为 `retire`，再通过 CI 发布。

## 第三方接入

### 运行时配置

将同源的 `runtime-config.js` 放在普通构建生成的 `index.html` 同级目录。把同步脚本加在应用入口模块之前。这里配置部署选项，用户的比对设置保存在其浏览器中。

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
  locale: 'zh-CN',
  maxDocxSizeMb: 40
};
```

| 配置项                | 默认值  | 说明                                                                                     |
| --------------------- | ------- | ---------------------------------------------------------------------------------------- |
| `documentInput`       | `local` | `local` 使用本地文件入口。`external` 使用 `window.DocDiffPro` API。`both` 提供两种入口。 |
| `showHeader`          | `true`  | 是否显示顶部工具栏。                                                                     |
| `showSampleDocuments` | `true`  | 是否显示内置示例文档入口。                                                               |
| `showGithubLink`      | `true`  | 是否在顶部工具栏显示作者仓库入口。                                                       |
| `locale`              | `auto`  | 支持 `auto`、`zh-CN` 和 `en`。`auto` 优先使用已保存语言，再检测浏览器语言。              |
| `maxDocxSizeMb`       | `25`    | 单个文件大小上限，必须是大于 0 的有限数字。                                              |

### 通过 API 载入文档

接入方负责鉴权、验证来源和取得文件，再将浏览器 `File` 对象传给应用。可通过 `ready` 标志或 `doc-diff-pro:ready` 窗口事件判断应用是否就绪，使用 `on()` 订阅事件，使用 `getState()` 读取状态。

```js
// 挂载前注册，在载入文档前订阅结果。
window.addEventListener('doc-diff-pro:ready', () => {
  const api = window.DocDiffPro;
  api.on('result', ({ summary, meta }) => {
    console.log(meta?.bizId, summary.total, api.getState().hasResult);
  });
  api.on('error', ({ message, meta, side, phase }) => {
    console.warn(meta?.bizId, side, phase, message);
  });
  api.loadDocuments({ baseline: baselineFile, revised: revisedFile, meta: { bizId: 'contract-42' } }).catch((error) => {
    // 导入失败还会触发 error。取消或被新请求替代时以 AbortError 拒绝。
    if (error.name === 'AbortError') return;
    console.warn(error.message);
  });
});
```

`baseline` 和 `revised` 可以分别传入，只传一侧时更新对应面板。可选 `meta`（`{ bizId?, source? }`）随调用透传，并在 `result` / `error` / `cleared` 事件中原样回传，便于业务对账。该 API 在 `external` 与 `both` 模式下安装，适用于同页面或同源 iframe。跨域接入由宿主实现带明确来源校验的 `postMessage` 适配层。

`loadDocuments()` 在导入成功后返回 `{ sequence }`，比对完成通过 `result` 通知。文件校验或解析失败时，Promise 会拒绝，并触发包含该次请求 `meta`、`phase: 'import'` 和已知面板 `side: 'A' | 'B'` 的 `error`。取消或被新请求替代时以 `AbortError` 拒绝，不发错误事件。`getState()` 返回 `{ ready, comparing, hasDocuments, hasResult, error }`，其中 `error` 包含面板导入错误。`result` 回调中的即时状态已提交，`comparing: false`、`hasResult: true`，正文为空的文档同样适用。

用 `showGithubLink` 控制作者仓库入口是否显示。设置 `showHeader: false` 会隐藏整个顶部工具栏，包括比对设置和界面偏好入口。

## 开发与测试

使用最新的 Node.js 和 pnpm，与 CI 选择的版本一致。

```bash
pnpm install
pnpm dev
```

普通构建先运行 `pnpm build`，再用 `pnpm preview` 预览。体验安装和离线功能时，先运行 `VITE_PWA_MODE=enabled pnpm build`，再启动预览。

### 回归测试命令

用 `pnpm exec playwright install chrome firefox webkit` 安装回归所需的浏览器。Linux 加上 `--with-deps`。

| 命令                                                          | 覆盖范围                                                                                 |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm format:check`、`pnpm lint`、`pnpm typecheck`            | 格式、Lint 和 TypeScript 检查。用 `pnpm format` 应用 Prettier 格式。                     |
| `pnpm test` 或 `pnpm test:coverage`                           | 单元测试。CI 按覆盖率门槛验收。                                                          |
| `pnpm test:e2e`                                               | Chrome、Firefox、WebKit 和移动布局的开发回归。加 `--project=desktop` 可只跑桌面 Chrome。 |
| 先 `pnpm build`，再 `pnpm test:e2e:production`                | 通过 Chrome 和 WebKit 验证生产 CSP 下的运行时配置、打包 Worker、内置示例和图片叠加。     |
| 先 `VITE_PWA_MODE=enabled pnpm build`，再 `pnpm test:e2e:pwa` | 用 Chrome 验证安装资格、离线启动和比对、版本更新，以及清除站点数据后恢复。               |

开发套件通过 5173 端口加载源码，生产冒烟测试使用 4173 端口。浏览器测试结果保存在 `test-results/` 下的各自目录。

### CI 与样本

PR 运行验证和浏览器测试。推送到 `main` 或在 `main` 手动完整运行 CI 时，两项任务通过后才会部署。Pages 发布通过检查的同一份构建产物，`build-info.json` 记录版本和提交。CI 上传已生成的浏览器报告和 trace，供排查问题。

排查 Linux WebKit 时，可手动运行 CI 并设置 `e2e_scope=webkit-diagnostics`。此模式检查服务退出、键盘焦点和同步滚动，报告用于诊断。构建和发布由完整 CI 流程负责。

内置示例是同一份软件服务采购合同的两个版本，包含保留的服务链路、从 100 万元改为 120 万元的付款计划、删除的验收规则和新增的数据泄露处置义务。高清图表标注了名称、单位和条款依据。安装依赖和 Chrome 后，可运行 `python3 scripts/build_sample_images.py` 重建图表。

自动化回归使用生成的 OOXML 样本。真实编辑器导出和手机上的原生安装需用对应的编辑器及设备验证。[回归样本与预期](./e2e/fixtures/README.md)

可运行 `git config blame.ignoreRevsFile .git-blame-ignore-revs`，让 `git blame` 跳过整库格式化提交。

## 技术说明

- DOCX 转换使用 npm 别名 `mammoth@npm:@xm721806280/mammoth`。DOMPurify 会清洗转换后的 HTML。依赖版本以 `package.json` 和 `pnpm-lock.yaml` 为准。
- 页眉页脚随文档解析，转换为版面线索，并从最终展示正文中排除。
- 文本差异由 diff-match-patch 在 Web Worker 中计算，长时间未完成的请求会超时。
- 不支持 Worker 时可回退到主线程，但会先检查文本长度，避免大文档长时间阻塞界面。
- 文本映射、空白折叠和归一化规则集中在 `src/utils/documentText.ts`。
- 差异结构分组集中在 `src/utils/diffGroupStructure.ts`。
- 版面干扰识别集中在 `src/utils/layoutNoise.ts`。
- 表格结构诊断集中在 `src/utils/tableStructureHint.ts`。
- 差异忽略和相似差异评分集中在 `src/utils/diffReview.ts`。
- `useComparisonLayout` 在首次绘制前构建差异索引，尺寸变化时只重新测量几何信息。`usePaneScrollSync` 统一管理主动滚动面板和同步循环保护，布局与导航通过方法调用协作，不共享可变的滚动状态。
- 图片缩放、平移、旋转翻转及双图联动运算集中在 `src/utils/imageViewport.ts` 的纯函数中。`ImagePreviewModal` 负责 DOM 交互、图片加载和渲染。
- 可取消的界面任务由 `useAnimationFrameRef` 和 `useTimeoutRef` 管理。清空视图时取消过期任务，导航时明确调度下一次测量。
- `AppErrorBoundary` 捕获渲染异常，以本地化提示和“重新开始”操作代替空白页面。文档只保存在内存中，重新开始后需要再加载。
- 主题 token 集中在 `src/utils/themeColor.ts`，界面文案集中在 `src/i18n/`。
- `scripts/pwa/` 生成 Manifest、安装图标和带版本的离线资源清单。`src/services/pwa.ts` 管理安装提示和当前窗口的离线状态。

## 开源许可

本项目基于 [MIT License](./LICENSE) 开源。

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
         <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&amp;weight=600&amp;size=28&amp;pause=1000&amp;repeat=false&amp;random=false&amp;center=true&amp;vCenter=true&amp;width=620&amp;height=56&amp;lines=DocDiff+Pro+-+DOCX+%E6%96%87%E6%A1%A3%E6%AF%94%E5%AF%B9%E5%B7%A5%E5%85%B7" alt="DocDiff Pro - DOCX 文档比对工具">
      </a>
   </div>
   <p align="center">
      <a href="https://721806280.github.io/doc-diff-pro/">在线体验</a>
      ·
      <a href="./README.md">English README</a>
      ·
      <a href="./LICENSE">MIT License</a>
   </p>
</div>

## 🌐 项目简介

`DocDiff Pro` 是一款浏览器优先的 `.docx` 文档比对工具，适用于文档审阅、校对和版本核对。你可以上传基准文档与修订文档，并在双栏视图中查看新增、删除和修改位置。

文档解析、文本归一化、差异计算和高亮均在浏览器内完成。应用不依赖后端比对服务，也不会主动将你的文档上传到服务器。

## ✨ 主要能力

- 📥 双栏上传基准文档（A）与修订文档（B），支持拖拽、替换、交换文档和内置示例。
- ⏳ 提供处理阶段提示，可取消导入或比对；取消比对后可使用已载入文档直接重试。
- 🔍 提供语义级、词组级、字符级三种审阅粒度，用于调整差异清理和分组方式。
- 📊 展示相似度与新增、删除、修改数量，并提供差异导航和差异地图。
- 🙈 支持临时忽略差异、查看或恢复已忽略项，并可批量处理相似差异。
- 🧹 支持忽略空白、统一全半角和版面过滤，减少页眉页脚、页码及重复版面文字干扰。
- 📋 提供表格结构提示，辅助判断新增行、缺失行、相邻行拆分或单元格数不一致。
- 🔗 支持同步滚动；窄屏设备可在基准文档和修订文档之间切换。
- 🖼️ 支持内嵌图片比对，按图片状态显示单图或双图预览，提供联动/独立缩放、旋转、翻转、还原及视觉相似度详情。
- 🧮 原生 Word 公式以 MathML 展示并参与比对，转换时保留支持的段落和表格对齐方式。
- 🔗 链接目标、上下标和显式行内换行也参与比对。
- 🎨 提供中英文界面、主题色以及日间、夜间和自动模式。外观默认跟随系统，界面偏好保存在本地。
- 🔌 支持运行时部署配置和浏览器 `File` 对象接入，便于嵌入第三方系统。

## ⚡ 快速使用

1. 打开[在线体验](https://721806280.github.io/doc-diff-pro/)，或在本地运行项目。
2. 上传或拖入基准文档与修订文档；也可以点击“加载示例”。两侧文档就绪后会自动开始比对。
3. 按需调整比对粒度和归一化规则。默认启用字符级、忽略空白、统一全半角、差异地图和同步滚动；版面过滤默认关闭。
4. 使用结果栏、差异地图或“上一处/下一处”按钮逐项审阅。macOS 上用 `Option+↑` 和 `Option+↓` 导航，Windows 和 Linux 上用 `Alt+↑` 和 `Alt+↓`。
5. 开启“差异忽略”后，可以点击差异执行忽略或恢复，也可以按 `I` 切换当前差异状态。忽略状态仅属于当前比对，重新比对时会清空。

内置示例为一份软件服务采购合同的两个版本，图表放在对应条款附近：保留不变的服务链路、随合同总额从 100 万元调整为 120 万元的付款计划、被删除的默认验收规则，以及新增的数据泄露处置义务。图中标明名称、单位和条款依据，并使用高清图片供放大查看。安装项目依赖与 Chrome 后，可运行 `python3 scripts/build_sample_images.py`，从合同数据重新生成这些图表。

## 🔍 比对粒度与差异计数

三种粒度都基于 `diff-match-patch` 的字符序列比对，不使用 NLP 语义模型，也不执行严格的自然语言分词：

- **语义级**：使用语义清理规则减少零碎片段，适合快速审阅。
- **词组级**：更积极地合并相近变化，适合内容核对；它不是严格的按词分词模式。
- **字符级**：尽量保持细粒度变化，适合逐字符校对。

高亮片段数量不一定等于结果栏中的差异数量。文本差异生成后还会按文档结构整理为审阅单元：

- 相邻段落、列表项、标题等正文块通常分别计数。
- 表格以行为主要审阅边界；同一行内多个单元格的变化通常计为一个差异。
- 同一组中同时存在删除和新增时计为“修改”，只存在一侧时计为“删除”或“新增”。

相似度根据当前归一化文本的编辑距离计算：

```text
1 - 编辑距离 / max(基准文本长度, 修订文本长度)
```

相似度只衡量文本字符。链接目标、上下标、公式或图片发生变化时，文本相似度可能仍为 100%；这些变化仍会出现在差异计数和审阅预览中。

## 🧹 文本归一化

### ↔️ 忽略空白

用于减少排版、转换或结构变化造成的空白干扰，当前会处理：

- 段落或列表项合并造成的多余换行或空白。
- 条款、列表编号后的版式空白，例如 `1.3.1. 访问`。
- 中文、英文、数字混排中的空白，例如 `2025 年`、`A 座`、`8 号`。
- 电话、日期、编号中的数字空白，例如 `010 59618935`。
- 邮箱、域名和 URL 中的局部空白，例如 `review. team@example. com`。
- 中文上下文中的字段标点空白，例如 `邮箱： name@example.com`。

普通英文词间空格不会默认忽略，例如 `Example Corp`，以免掩盖英文正文中的真实差异。

### 📏 统一全半角

用于统一全角 ASCII 与半角 ASCII 的差异，包括全角字母、数字和常见符号。

### 🧾 版面过滤

DocDiff Pro 会在正式比对前把版面内容和正文内容分离：

- 原生 DOCX 页眉页脚会在解析时读取，用作版面线索、列入版面明细，并从展示正文中移除。
- 开启“版面过滤”后，正文中命中页眉页脚线索的转换内容也会从比对输入中排除。
- 可识别 `第1页/共5页`、`1/5`、`Page 1 of 5`、`P. iv of x`、`页码：1` 等页码文本。
- 可过滤重复的独立提示，例如“内部资料 请勿外传”或 `Confidential`。其他重复文字需有原生页眉页脚线索或页码特征；仅有“保密”等关键词或联系字段不会删除正文条款。
- 为避免误删正文，电话、邮箱、联系人等片段线索只用于带页码特征的候选文本。
- 结果栏中的“版面干扰”数量可点击查看明细。

## 🔒 隐私说明

- 文档通过浏览器 File API 读取，并在本地解析和比对；在线体验站点是静态 GitHub Pages 页面。
- 应用仅将界面语言、主题和比对设置写入 `localStorage`，不会持久化上传的文档、差异内容或忽略状态。
- 关闭或刷新仍有文档的页面前，浏览器会提示确认，以免误丢当前会话。
- 第三方接入方如何获取、传输或保存传入的文件不属于本应用控制范围。

## 📌 支持范围与限制

- 仅支持 `.docx` 文件；不支持 `.doc`、`.pdf`、扫描件或 OCR 流程。
- 单个文件默认不能超过 25 MB，可通过运行时配置调整。该上限只用于上传校验，不代表所有复杂文档都能在相同时间内完成比对。
- 通过内容指纹和视觉特征比对内嵌图片。视觉相似度为估算值，不代表改动面积；图片文字不会执行 OCR。
- 唯一且字节相同的图片还会结合对齐后的正文位置检测移动。重复的相同图片，以及位于大段改写文本中的图片位置，可能无法确定。
- 图片解码和预览共用资源限制：单图最多 4000 万像素、32 MiB，每份文档累计最多 1.6 亿像素，按不同图片内容计量。超预算或尺寸无法验证的图片仍按字节比较，但不提供可加载的预览源，面板会说明限制；SVG 也计入其内嵌位图和滤镜图片的资源。使用相对尺寸、根节点样式、样式表、动画或 HTML 子内容的 SVG 无法可靠核算视口或资源，只保留字节比较。
- DOCX 到 HTML 的转换效果取决于 mammoth。应用会尽量保留可转换的段落、列表、表格和图片，但复杂 Word 版式不一定与 Microsoft Word 一致。
- 原生 Word 公式转换为 MathML 后参与比对。旧式嵌入公式对象、图表和不支持的绘图仍可能无法展示，转换提示会说明这些限制。
- 需要支持 File API、Web Worker 和 ES module 的现代浏览器；不支持 Internet Explorer。
- Worker 比对超时或浏览器资源不足时，比对可能失败，界面会保留错误提示和重试入口。
- 取消会终止正文 Worker、停止后续图片批次并丢弃旧结果；已开始的同步转换片段需执行到下一个检查点才能退出。取消设置重算时保留上次结果。

## 🔌 第三方系统接入

部署方可在应用入口脚本执行前注入运行时配置。生产 CSP 允许同源脚本：将配置放入部署目录中与 `index.html` 同级的 `runtime-config.js`，并在应用入口模块之前添加以下同步脚本。部署配置与用户保存在浏览器中的比对设置相互独立。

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

| 配置项                | 默认值  | 说明                                                                                                             |
| --------------------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `documentInput`       | `local` | `local` 显示本地文件入口；`external` 关闭本地上传并启用 `window.DocDiffPro` API；`both` 同时保留本地上传与 API。 |
| `showHeader`          | `true`  | 是否显示顶部工具栏。                                                                                             |
| `showSampleDocuments` | `true`  | 是否显示内置示例文档入口。                                                                                       |
| `showGithubLink`      | `true`  | 是否在顶部工具栏显示作者仓库入口。                                                                               |
| `locale`              | `auto`  | 支持 `auto`、`zh-CN` 和 `en`。`auto` 优先使用已保存语言，再检测浏览器语言。                                      |
| `maxDocxSizeMb`       | `25`    | 单个文件大小上限，必须是大于 0 的有限数字。                                                                      |

`documentInput: 'external'` 不支持 URL 输入。接入方应先完成鉴权、来源验证和文件获取，再将浏览器 `File` 对象传给已挂载的应用。API 暴露 `ready` 标志与 `doc-diff-pro:ready` 窗口事件让接入方无需轮询，`on()` 订阅生命周期与比对事件，`getState()` 查询当前状态：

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
    // 导入失败还会触发 error；取消或被新请求替代时以 AbortError 拒绝。
    if (error.name === 'AbortError') return;
    console.warn(error.message);
  });
});
```

`baseline` 和 `revised` 可只传入其中一侧——只传一侧时仅更新对应面板，不会因缺另一侧阻断。可选 `meta`（`{ bizId?, source? }`）随调用透传，并在 `result` / `error` / `cleared` 事件中原样回传，便于业务对账。该 API 在 `external` 与 `both` 模式下安装，适用于同页面或同源 iframe。跨域 iframe 需要接入方增加带明确来源校验的 `postMessage` 适配层；应用不会开放无来源校验的消息入口。

`loadDocuments()` 在导入成功后返回 `{ sequence }`，比对完成通过 `result` 通知。文件校验或解析失败时，Promise 会拒绝，并触发包含该次请求 `meta`、`phase: 'import'` 和已知面板 `side: 'A' | 'B'` 的 `error`。取消或被新请求替代时以 `AbortError` 拒绝，不发错误事件。`getState()` 返回 `{ ready, comparing, hasDocuments, hasResult, error }`，其中 `error` 包含面板导入错误；`result` 回调中的即时状态已提交，`comparing: false`、`hasResult: true`，正文为空的文档同样适用。

GitHub 入口固定指向作者仓库，不支持运行时替换，只能通过 `showGithubLink` 控制显示。设置 `showHeader: false` 会隐藏整个顶部工具栏，包括比对设置和界面偏好入口。

默认构建路径为 `/doc-diff-pro/`。构建到其他子路径时可设置以 `/` 开头和结尾的 `VITE_BASE_PATH`：

```bash
VITE_BASE_PATH=/document-tools/ pnpm build
```

## 🛠️ 本地开发

使用最新的 Node.js 和 pnpm，CI 同样使用两者的 `latest` 版本。

```bash
pnpm install
pnpm dev
```

常用检查：

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

通过 `pnpm exec playwright install chrome firefox webkit` 安装测试浏览器（Linux 加 `--with-deps`）。E2E 覆盖 Chrome、Firefox、WebKit，以及 Chrome/WebKit 的手机布局；加 `--project=desktop` 可只运行 Chrome。回归样本的来源与预期见[样本说明](./e2e/fixtures/README.md)，目前为生成的 OOXML 包，真实编辑器导出和实体手机仍需分别验收。

`pnpm format` 使用 Prettier 格式化文件。CI 在每个 PR 上执行这些检查，并校验单测覆盖率。推送到 `main` 或在 `main` 上手动执行 CI 时，只有验证和浏览器测试均通过后才部署；Pages 直接发布同一次运行的构建产物，`build-info.json` 记录对应版本和提交。

排查 Linux WebKit 时，可手动运行 CI 并选择 `e2e_scope=webkit-diagnostics`：先用一个小用例检查服务器是否正常退出，再运行桌面和移动端 WebKit 的键盘焦点、滚动同步回归用例。该模式跳过构建且不会部署；推送和 PR 仍执行完整检查。失败或取消时也会上传报告和原始 trace，测试步骤与任务均设有执行时限。

完成构建后可本地预览：

```bash
pnpm preview
```

## 🔧 技术说明

- 📦 DOCX 转换使用 npm 别名 `mammoth@npm:@xm721806280/mammoth`；生成的 HTML 会通过 DOMPurify 清洗。依赖版本以 `package.json` 和 `pnpm-lock.yaml` 为准。
- 🧾 页眉页脚随文档解析，转换为版面线索，并从最终展示正文中排除。
- 🧮 文本差异由 diff-match-patch 在 Web Worker 中计算；长时间未完成的请求会超时。
- 🧯 不支持 Worker 时可回退到主线程，但会先检查文本长度，避免大文档长时间阻塞界面。
- 🧱 文本映射、空白折叠和归一化规则集中在 `src/utils/documentText.ts`。
- 🧭 差异结构分组集中在 `src/utils/diffGroupStructure.ts`。
- 🧹 版面干扰识别集中在 `src/utils/layoutNoise.ts`。
- 📋 表格结构诊断集中在 `src/utils/tableStructureHint.ts`。
- 🙈 差异忽略和相似差异评分集中在 `src/utils/diffReview.ts`。
- 🪟 `useComparisonLayout` 在首次绘制前构建差异索引，尺寸变化时只重新测量几何信息；`usePaneScrollSync` 统一管理主动滚动面板和同步循环保护，布局与导航通过方法调用协作，不共享可变的滚动状态。
- 🖼️ 图片缩放、平移、旋转翻转及双图联动运算集中在 `src/utils/imageViewport.ts` 的纯函数中；`ImagePreviewModal` 负责 DOM 交互、图片加载和渲染。
- ⏱️ 可取消的界面任务由 `useAnimationFrameRef` 和 `useTimeoutRef` 管理；清空视图时取消过期任务，导航时明确调度下一次测量。
- 🛟 `AppErrorBoundary` 捕获渲染异常，以本地化提示和“重新开始”操作代替空白页面；文档只保存在内存中，重新开始后需要再次加载。
- 🎨 主题 token 集中在 `src/utils/themeColor.ts`，界面文案集中在 `src/i18n/`。

## 📜 开源许可

本项目基于 [MIT License](./LICENSE) 开源。

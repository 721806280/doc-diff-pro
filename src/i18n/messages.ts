export const SUPPORTED_LOCALES = ['en', 'zh-CN'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

const en = {
  app: {
    documentTitle: 'DocDiff Pro - DOCX Document Comparison',
    retryCompare: 'Compare again',
    cancelProcessing: 'Cancel',
    importing: 'Importing documents…',
    comparisonCancelled: 'Comparison canceled.',
    cancelledWithResult: 'Comparison canceled. Showing the previous result.',
    comparePhases: {
      preparing: 'Preparing documents…',
      text: 'Comparing text…',
      images: 'Comparing images and equations…',
      finalizing: 'Organizing differences…'
    },
    newComparisonConfirm: 'Clear both documents and start a new comparison?',
    confirmNewComparisonTitle: 'Start a new comparison',
    confirmNewComparisonAction: 'Clear documents',
    cancelAction: 'Cancel',
    localProcessingNotice: 'Documents stay in this browser',
    pwaUpdateReady: 'Update ready. Close this app’s windows and reopen it.',
    loadSample: 'Load sample',
    loadingSample: 'Loading sample...',
    sampleOriginalFileName: 'sample-baseline.docx',
    sampleRevisedFileName: 'sample-revised.docx',
    crash: {
      title: 'Something went wrong',
      description:
        'The page hit an unexpected error and could not continue. Your documents never left this browser, but they need to be loaded again.',
      restart: 'Start over'
    },
    documents: {
      A: {
        title: 'Original document (A)',
        emptyLabel: 'No original document',
        reuploadTitle: 'Choose a different original document',
        uploadTitle: 'Upload original document (A)',
        uploadHint: 'Choose the source .docx file.',
        externalWaitingText: 'Waiting for the connected system to provide the original document.',
        waitingText: 'Original document is ready. Upload the revised document on the right to start comparing.'
      },
      B: {
        title: 'Revised document (B)',
        emptyLabel: 'No revised document',
        reuploadTitle: 'Choose a different revised document',
        uploadTitle: 'Upload revised document (B)',
        uploadHint: 'Choose the updated .docx file.',
        externalWaitingText: 'Waiting for the connected system to provide the revised document.',
        waitingText: 'Revised document is ready. Upload the original document on the left to start comparing.'
      }
    },
    notices: {
      parseCompleteWithWarnings(fileName: string, count: number): string {
        return `${fileName} was parsed with ${count} conversion ${count === 1 ? 'warning' : 'warnings'}.`;
      },
      parseFailed: 'Could not parse the document. Check the file and try again.',
      settingsUpdated: 'Settings updated. Comparing again...',
      settingsReset: 'Default compare settings restored.',
      documentsSwapped: 'Baseline and revised documents swapped.',
      newComparisonStarted: 'Ready for a new comparison.',
      sampleLoadFailed: 'Could not load the sample documents.',
      compareFailed: 'Could not compare the documents. Adjust the files or settings and try again.',
      compareRefreshed: 'Comparison updated with the latest settings.',
      importCancelled: 'Import canceled.'
    },
    errors: {
      invalidType: 'Only .docx files are supported. Choose a different document.',
      fileTooLarge(maxSizeMb: number): string {
        return `This file is larger than ${maxSizeMb} MB. Compress images or split the document before uploading.`;
      },
      emptyFile: 'This file is empty. Choose a valid document.',
      parseFailed(detail: string): string {
        return `Could not parse this DOCX file. ${detail}`;
      },
      compareFailed(detail: string): string {
        return `Could not compare the documents: ${detail}`;
      }
    }
  },
  header: {
    diffGranularityLabel: 'Diff Level',
    granularityOptions: {
      semantic: 'Semantic - quick review',
      word: 'Word - content check',
      char: 'Character - detailed proofing'
    },
    granularityCompactOptions: {
      semantic: 'Semantic',
      word: 'Word',
      char: 'Char'
    },
    compareSettingsAria: 'Compare settings',
    swapDocumentsTitle: 'Swap baseline and revised documents',
    newComparisonTitle: 'Start a new comparison',
    clearDocumentsTitle: 'Clear current documents',
    resetSettingsLabel: 'Restore defaults',
    resetSettingsTitle: 'Restore default compare settings',
    compareRulesLabel: 'Compare rules',
    ignoreSpacesTitle: 'Ignore spacing differences, including regular spaces, full-width spaces, and tabs.',
    ignoreSpaces: 'Ignore spaces',
    ignoreFullHalfWidthTitle: 'Treat full-width and half-width letters, numbers, and common symbols as equivalent.',
    ignoreFullHalfWidth: 'Normalize width',
    filterLayoutNoiseTitle:
      'Filter converted body text that looks like page headers, footers, page numbers, or repeated layout text.',
    filterLayoutNoise: 'Layout filter',
    viewOptionsLabel: 'View options',
    themeColorLabel: 'Theme color',
    themeColorOptions: {
      indigo: 'Indigo',
      blue: 'Blue',
      teal: 'Teal',
      rose: 'Rose',
      amber: 'Amber'
    },
    syncScrollTitle: 'Scroll both documents together by difference position.',
    syncScroll: 'Sync scrolling',
    showTableHintsTitle: 'Show question markers for table structure differences that are hard to verify visually.',
    showTableHints: 'Table hints',
    showDiffMapTitle: 'Show a compact overview of difference positions between the documents.',
    showDiffMap: 'Difference map',
    enableDiffIgnoreTitle: 'Allow differences to be excluded from review and navigation.',
    enableDiffIgnore: 'Difference ignore',
    enableSimilarDiffs: 'Similar difference suggestions',
    enableSimilarDiffsOff: 'Off',
    enableSimilarDiffsOffTitle: 'Do not recommend similar differences.',
    similarDiffLevel: {
      strict: 'Strict',
      balanced: 'Balanced',
      loose: 'Loose'
    },
    similarDiffLevelTitle: {
      strict: 'Match at 86% or above. Fewer candidates with lower false positives.',
      balanced: 'Match at 72% or above. Balanced candidate coverage.',
      loose: 'Match at 62% or above. More candidates that need closer review.'
    },
    githubLabel: 'Open GitHub repository',
    switchAppearanceMode: {
      light: 'Switch to light mode',
      dark: 'Switch to night mode',
      auto: 'Switch to automatic mode (follow system)'
    },
    appearanceModeStatus: {
      light: 'Light mode',
      dark: 'Night mode',
      auto: {
        light: 'Following system (currently light)',
        dark: 'Following system (currently dark)'
      }
    },
    languageLabel: 'Interface language',
    english: 'EN',
    chinese: '中文',
    shortcutsLabel: 'Shortcuts',
    shortcutNavigate: 'Difference navigation',
    shortcutIgnore: 'Ignore / restore current'
  },
  documentPane: {
    conversionWarnings: 'Conversion warnings',
    conversionWarningCount(count: number): string {
      return `${count} conversion ${count === 1 ? 'warning' : 'warnings'}`;
    },
    changeDocument: 'Replace',
    dropToReplace: 'Drop to replace document',
    mobileViewLabel: 'Document view',
    mobileOriginal: 'Baseline (A)',
    mobileRevised: 'Revised (B)',
    uploadSupport: 'Click or drag to upload',
    uploadPairSupport: 'Click or drag to upload. Drop two files to fill A, then B.',
    uploadAction: 'Choose file',
    parsing: 'Parsing document...',
    parsePhases: {
      reading: 'Reading file…',
      converting: 'Converting document…',
      images: 'Processing images…'
    },
    comparing: 'Analyzing differences...',
    failedTitle: 'Could not process document',
    embeddedImageAlt: 'Embedded document image',
    imageDifferenceLabel: 'Image',
    imagePreviewTitle: 'Image preview',
    imagePreviewLabel: 'View image full size',
    imageCompareLabel: 'Compare this image',
    unrenderableImageLabel: '(cannot be previewed)',
    imagePreviewUnavailableLabel: 'Preview unavailable; original bytes are still compared.',
    limitedImageCount(count: number): string {
      return `${count} ${count === 1 ? 'image' : 'images'} without preview`;
    },
    limitedImageTitle:
      'These images exceed the preview budget or have unverifiable dimensions. Their original bytes are still compared.',
    semanticDifferenceLabels: {
      hyperlink: 'Link',
      noHyperlink: 'No link',
      superscript: 'Superscript',
      subscript: 'Subscript',
      normalText: 'Normal text',
      lineBreak: 'Line break'
    },
    emptyDocumentHtml: '<p>(Empty document)</p>',
    status: {
      parsing: 'Parsing',
      ready: 'Ready',
      error: 'Failed',
      idle: 'Not uploaded'
    },
    textLength(countLabel: string, count: number): string {
      return `${countLabel} ${count === 1 ? 'char' : 'chars'}`;
    },
    imageCount(countLabel: string, count: number): string {
      return `${countLabel} ${count === 1 ? 'image' : 'images'}`;
    },
    droppedImageCount(count: number): string {
      return `${count} ${count === 1 ? 'item' : 'items'} not comparable`;
    },
    droppedImageTitle:
      'Images in a format the converter supplied but no browser renders, usually EMF or WMF vector art.',
    revisionCount(count: number): string {
      return `${count} ${count === 1 ? 'revision mark' : 'revision marks'}`;
    },
    revisionTitle:
      'This document still holds tracked changes. The comparison shows it with every revision accepted — insertions applied, deletions dropped.',
    revisionBreakdown(insertions: number, deletions: number): string {
      return `${insertions} inserted, ${deletions} deleted.`;
    },
    nativeGraphicsDetail(count: number): string {
      return (
        `${count} ${count === 1 ? 'figure' : 'figures'} Word draws itself — charts, SmartArt, shapes or text` +
        ' boxes. The converter emits nothing at all for these.'
      );
    },
    embeddedObjectDetail(count: number): string {
      return `${count} embedded ${count === 1 ? 'object' : 'objects'}, such as an embedded spreadsheet, PDF or Visio diagram — a file stored in the package with a preview picture in its place.`;
    },
    embeddedObjectLabel(progId: string, title: string): string {
      const base = (String(progId).split('.')[0] ?? '').toLowerCase();
      let kind: string;
      switch (base) {
        case 'excel':
          kind = 'Excel worksheet';
          break;
        case 'word':
          kind = 'Word document';
          break;
        case 'powerpoint':
          kind = 'PowerPoint slide';
          break;
        case 'visio':
          kind = 'Visio diagram';
          break;
        case 'equation':
          kind = 'Equation editor object';
          break;
        case 'package':
          kind = 'Embedded file';
          break;
        case 'vml-image':
          kind = 'VML image';
          break;
        default:
          kind = 'Embedded object';
      }
      return title ? `${kind} — ${title}` : kind;
    },
    formulaDetail(count: number): string {
      return (
        `${count} ${count === 1 ? 'formula' : 'formulas'}. These leave no placeholder behind, so an edited` +
        ' equation produces no difference.'
      );
    }
  },
  imagePreview: {
    title: 'Image comparison',
    original: 'Original',
    revised: 'Revised',
    similarity: 'Similarity',
    similarityHint:
      'Based on visual appearance, not the amount changed. Even an important number edit may score highly. Check the highlighted differences.',
    canvas: 'Image canvas',
    tools: 'Image tools',
    difference: 'Difference overlay',
    differenceLayer: 'Overlay view',
    differenceLayerDiff: 'Diff',
    differenceLayerHint:
      'Switch between highlighted diff, original, and revised in place (hold Space to peek original)',
    differenceLegendChanged: 'Changed',
    differenceLegendRemoved: 'Removed',
    differenceLegendPeek: 'Hold Space for original',
    differencePeeking: 'Comparing original · Release Space to return',
    sideBySideHint: 'Return to side-by-side comparison',
    differenceHint: 'Show changes in red over the revised image',
    differenceLoading: 'Preparing difference overlay…',
    differenceError: 'The difference overlay could not be generated. You can compare the original images side by side.',
    scaledComparison: 'The image sizes differ. They have been scaled proportionally for comparison.',
    differentDimensions:
      'The image shapes differ. Original proportions are preserved and the top-left corners are aligned.',
    reducedResolution: 'This overlay uses a reduced resolution. Use the side-by-side images to check fine details.',
    zoom: 'Zoom',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    actualSize: 'Actual size (100%)',
    actualSizeHint: 'Toggle actual size and fit',
    fit: 'Fit',
    orientation: 'Rotate and flip',
    rotateLeft: 'Rotate left 90°',
    rotateRight: 'Rotate right 90°',
    flipHorizontal: 'Flip horizontally',
    flipVertical: 'Flip vertically',
    resetView: 'Reset view',
    resetHint: 'Clear rotation and flips, then fit the image',
    linked: 'Linked',
    linkViews: 'Link image controls',
    linkHint: 'Match zoom and position while keeping each orientation, then adjust both together',
    unlinkHint: 'Turn off, then select an image to adjust it independently',
    keyboardHint:
      'Arrow keys pan, + and − zoom, 0 fits, 1 shows actual size, R and Shift+R rotate, H and V flip, and Home resets the view.',
    loading: 'Loading image…',
    missing: { A: 'No image in the original', B: 'No image in the revision' },
    unmatched: 'No matching image found',
    unavailable: 'This image format cannot be previewed',
    loadError: 'Image could not load. Close the preview and reload the document.',
    counterpartUnavailable: {
      A: 'The corresponding original image cannot be previewed',
      B: 'The corresponding revised image cannot be previewed'
    },
    status: {
      unchanged: 'Identical',
      revised: 'Modified',
      moved: 'Position changed',
      inserted: 'Added',
      deleted: 'Removed',
      unmatched: 'No match',
      uncompared: 'Not verified'
    }
  },
  diffNavigator: {
    exportPdf: 'Export',
    exportPdfFileName: 'comparison',
    exportPdfHint: 'Download the side-by-side comparison as a PDF.',
    preparingPdf: 'Preparing PDF…',
    exportPdfFailed: 'Could not create the comparison PDF. Try exporting again.',
    noDiffsTag: 'No differences',
    noDiffsWithinScope: 'No differences in parsed content',
    differenceCount(count: number): string {
      return count === 1 ? '1 diff' : `${count} diffs`;
    },
    activeDifferenceCount(active: number, total: number): string {
      return `${active} / ${total} diffs`;
    },
    similarity: 'Text similarity',
    similarityTitle: 'Calculated from edit distance after applying the current normalization settings.',
    modified: 'Modified',
    inserted: 'Added',
    deleted: 'Deleted',
    filterByKindTitle(kind: string): string {
      return `Show only ${String(kind).toLowerCase()} differences`;
    },
    clearFilterTitle: 'Click again to show all differences',
    allFilteredDiffsIgnored: 'All filtered differences are ignored.',
    showAllDiffs: 'Show all',
    layoutNoiseFiltered(count: number): string {
      return `Layout ${count}`;
    },
    layoutNoiseTitle:
      'Headers, footers, page numbers, or repeated layout text excluded from the comparison. Click to view.',
    layoutNoiseDetailsTitle: 'Layout details',
    layoutNoiseDetailsCount(count: number): string {
      return `${count} ${count === 1 ? 'item' : 'items'}`;
    },
    layoutNoiseSide: {
      original: 'Baseline document',
      revised: 'Revised document'
    },
    layoutNoiseReason: {
      hint: 'Header/footer',
      'page-number': 'Page number',
      'repeated-layout-text': 'Repeated layout text'
    },
    layoutNoiseSource: {
      native: 'Outside body'
    },
    tableHintSides: {
      original: 'Baseline document',
      revised: 'Revised document'
    },
    tableHintMessages: {
      singleRowInserted(_tableNumber: number, rowLabel: string): string {
        return `Revised row ${rowLabel} was likely added.`;
      },
      singleRowDeleted(_tableNumber: number, rowLabel: string): string {
        return `Baseline row ${rowLabel} is likely missing in the revised table.`;
      },
      rowContentShift(_tableNumber: number, side: string, rowLabel: string): string {
        return `Content near ${side} row ${rowLabel} appears split across adjacent rows.`;
      },
      cellCountMismatch(_tableNumber: number, rowLabel: string): string {
        return `Row ${rowLabel} has a different cell count.`;
      }
    },
    currentPositionAria(current: number, total: number): string {
      return `Current difference: ${current} / ${total}`;
    },
    diffMapLabel: 'Difference map',
    diffMapItem(index: number, kind: string): string {
      return `Difference ${index}: ${kind}`;
    },
    difference: 'Diff',
    ignoredDiffs(count: number): string {
      return `Ignored ${count}`;
    },
    ignoredDetailsTitle: 'Ignored differences',
    ignoredSelectedCount(count: number): string {
      return `${count} ignored`;
    },
    ignoredDiffKind: {
      modified: 'Modified',
      inserted: 'Added',
      deleted: 'Deleted'
    },
    emptyDiffPreview: 'No content',
    ignoreHere: 'Ignore',
    ignoreHereTitle: 'Exclude this difference from review navigation.',
    unignoreHere: 'Restore',
    unignoreHereTitle: 'Return this difference to review navigation.',
    similarDiffsLabel: 'Batch process',
    similarDiffs(count: number): string {
      return `Similar ${count}`;
    },
    similarDiffsTitle(count: number): string {
      return `Review ${count} similar ${count === 1 ? 'difference' : 'differences'}.`;
    },
    batchProcessTitle: 'Batch process',
    similarCurrentLabel: 'Current difference',
    similarScore(score: string): string {
      return `${score} similar`;
    },
    selectedSimilar(selected: number, total: number): string {
      return `Selected ${selected}/${total}`;
    },
    viewSimilarDiff: 'View',
    selectAllSimilar: 'Select all',
    clearSimilarSelection: 'Clear',
    ignoreSelectedSimilar(count: number): string {
      return count === 0 ? 'Ignore' : `Ignore ${count}`;
    },
    selectCurrentDiff: 'Select current difference',
    selectSimilarDiff(index: number): string {
      return `Select similar difference ${index}`;
    },
    restoreIgnored: 'Restore all',
    allDiffsIgnored: 'All differences are ignored.',
    closeDetails: 'Close',
    previous: 'Previous',
    next: 'Next',
    shortcutTitle(label: string, shortcut: string): string {
      return `${label} (${shortcut})`;
    }
  }
};

export type I18nMessages = typeof en;

const zhCN: I18nMessages = {
  app: {
    documentTitle: 'DocDiff Pro - DOCX 文档比对',
    retryCompare: '重新比对',
    cancelProcessing: '取消',
    importing: '正在导入文档…',
    comparisonCancelled: '比对已取消',
    cancelledWithResult: '比对已取消，正在显示上次结果',
    comparePhases: {
      preparing: '正在准备文档…',
      text: '正在比对正文…',
      images: '正在比对图片和公式…',
      finalizing: '正在整理差异…'
    },
    newComparisonConfirm: '清空两份文档并开始新的比对吗？',
    confirmNewComparisonTitle: '开始新的比对',
    confirmNewComparisonAction: '清空文档',
    cancelAction: '取消',
    localProcessingNotice: '文档仅在当前浏览器本地处理',
    pwaUpdateReady: '新版已就绪，关闭此应用的窗口后重新打开即可更新。',
    loadSample: '加载示例',
    loadingSample: '正在加载...',
    sampleOriginalFileName: '示例-基准文档.docx',
    sampleRevisedFileName: '示例-修订文档.docx',
    crash: {
      title: '页面出现异常',
      description: '页面遇到意外错误，无法继续运行。文档始终没有离开当前浏览器，但需要重新加载。',
      restart: '重新开始'
    },
    documents: {
      A: {
        title: '基准文档 (A)',
        emptyLabel: '未上传基准文档',
        reuploadTitle: '重新选择基准文档',
        uploadTitle: '上传基准文档 (A)',
        uploadHint: '选择用于对照的原始 .docx 文件',
        externalWaitingText: '等待接入系统提供基准文档',
        waitingText: '基准文档已就绪，请上传右侧修订文档后开始比对'
      },
      B: {
        title: '修订文档 (B)',
        emptyLabel: '未上传修订文档',
        reuploadTitle: '重新选择修订文档',
        uploadTitle: '上传修订文档 (B)',
        uploadHint: '选择需要核对的新版 .docx 文件',
        externalWaitingText: '等待接入系统提供修订文档',
        waitingText: '修订文档已就绪，请上传左侧基准文档后开始比对'
      }
    },
    notices: {
      parseCompleteWithWarnings(fileName: string, count: number): string {
        return `${fileName} 解析完成，存在 ${count} 条转换提示`;
      },
      parseFailed: '文档解析失败，请检查文件后重试',
      settingsUpdated: '设置已更新，正在重新比对...',
      settingsReset: '已恢复默认比对设置',
      documentsSwapped: '已交换基准文档和修订文档',
      newComparisonStarted: '可以开始新的文档比对',
      sampleLoadFailed: '示例文档加载失败，请稍后重试',
      compareFailed: '文档比对失败，请调整文件或设置后重试',
      compareRefreshed: '已根据最新设置刷新比对结果',
      importCancelled: '已取消导入'
    },
    errors: {
      invalidType: '仅支持上传 .docx 文件，请重新选择文档。',
      fileTooLarge(maxSizeMb: number): string {
        return `文件超过 ${maxSizeMb} MB。建议压缩图片或拆分文档后再上传。`;
      },
      emptyFile: '文件内容为空，请重新选择有效文档。',
      parseFailed(detail: string): string {
        return `无法解析该 DOCX 文件。${detail}`;
      },
      compareFailed(detail: string): string {
        return `文档比对失败：${detail}`;
      }
    }
  },
  header: {
    diffGranularityLabel: '比对粒度',
    granularityOptions: {
      semantic: '语义级 - 适合快速审阅',
      word: '词组级 - 适合内容核对',
      char: '字符级 - 适合精细校对'
    },
    granularityCompactOptions: {
      semantic: '语义',
      word: '词组',
      char: '字符'
    },
    compareSettingsAria: '比对设置',
    swapDocumentsTitle: '交换基准文档和修订文档',
    newComparisonTitle: '开始新的文档比对',
    clearDocumentsTitle: '清空当前文档',
    resetSettingsLabel: '恢复默认',
    resetSettingsTitle: '恢复默认比对设置',
    compareRulesLabel: '比对规则',
    ignoreSpacesTitle: '忽略普通空格、全角空格、制表符等版式差异',
    ignoreSpaces: '忽略空白',
    ignoreFullHalfWidthTitle: '统一全角与半角字母、数字和常见符号后再比对',
    ignoreFullHalfWidth: '统一全半角',
    filterLayoutNoiseTitle: '过滤正文里混入的页眉、页脚、页码和重复版面文字',
    filterLayoutNoise: '版面过滤',
    viewOptionsLabel: '查看方式',
    themeColorLabel: '主题色',
    themeColorOptions: {
      indigo: '靛蓝',
      blue: '蓝色',
      teal: '青绿',
      rose: '玫红',
      amber: '琥珀'
    },
    syncScrollTitle: '开启后，两侧文档会按差异位置同步滚动，便于长文对照',
    syncScroll: '同步滚动',
    showTableHintsTitle: '显示表格结构差异的问号标记，点击后查看辅助判断提示',
    showTableHints: '结构标记',
    showDiffMapTitle: '在两份文档之间显示差异位置概览',
    showDiffMap: '差异地图',
    enableDiffIgnoreTitle: '允许将无需处理的差异排除在审阅和导航之外',
    enableDiffIgnore: '差异忽略',
    enableSimilarDiffs: '相似推荐',
    enableSimilarDiffsOff: '关闭',
    enableSimilarDiffsOffTitle: '不推荐相似差异',
    similarDiffLevel: {
      strict: '严格',
      balanced: '均衡',
      loose: '宽松'
    },
    similarDiffLevelTitle: {
      strict: '匹配度不低于 86%，候选更少，误选风险更低',
      balanced: '匹配度不低于 72%，候选数量和准确性较均衡',
      loose: '匹配度不低于 62%，候选更多，需要更仔细确认'
    },
    githubLabel: '打开 GitHub 仓库',
    switchAppearanceMode: {
      light: '切换到日间模式',
      dark: '切换到夜间模式',
      auto: '切换到自动模式（跟随系统）'
    },
    appearanceModeStatus: {
      light: '当前为日间模式',
      dark: '当前为夜间模式',
      auto: {
        light: '跟随系统（当前为日间）',
        dark: '跟随系统（当前为夜间）'
      }
    },
    languageLabel: '界面语言',
    english: 'EN',
    chinese: '中文',
    shortcutsLabel: '快捷键',
    shortcutNavigate: '差异导航',
    shortcutIgnore: '忽略 / 恢复当前差异'
  },
  documentPane: {
    conversionWarnings: '转换提示',
    conversionWarningCount(count: number): string {
      return `${count} 条转换提示`;
    },
    changeDocument: '更换文档',
    dropToReplace: '释放以替换当前文档',
    mobileViewLabel: '文档视图',
    mobileOriginal: '基准文档 (A)',
    mobileRevised: '修订文档 (B)',
    uploadSupport: '支持点击或拖拽上传',
    uploadPairSupport: '支持点击或拖拽上传，可一次拖入两份，依次填入 A、B',
    uploadAction: '选择文件',
    parsing: '正在解析文档...',
    parsePhases: {
      reading: '正在读取文件…',
      converting: '正在转换文档…',
      images: '正在处理图片…'
    },
    comparing: '正在分析文档差异...',
    failedTitle: '文档处理失败',
    embeddedImageAlt: '文档嵌入图片',
    imageDifferenceLabel: '图片',
    imagePreviewTitle: '图片预览',
    imagePreviewLabel: '查看原图',
    imageCompareLabel: '放大对比图片',
    unrenderableImageLabel: '（无法预览）',
    imagePreviewUnavailableLabel: '无法预览，仍按原始字节比较。',
    limitedImageCount(count: number): string {
      return `${count} 张图片无法预览`;
    },
    limitedImageTitle: '图片超出预览预算或尺寸无法验证，仍按原始字节参与比较。',
    semanticDifferenceLabels: {
      hyperlink: '链接目标',
      noHyperlink: '无链接',
      superscript: '上标',
      subscript: '下标',
      normalText: '普通文字',
      lineBreak: '换行'
    },
    emptyDocumentHtml: '<p>（空文档）</p>',
    status: {
      parsing: '解析中',
      ready: '已就绪',
      error: '处理失败',
      idle: '待上传'
    },
    textLength(countLabel: string): string {
      return `${countLabel} 字`;
    },
    imageCount(countLabel: string): string {
      return `${countLabel} 张图`;
    },
    droppedImageCount(count: number): string {
      return `${count} 处内容无法对比`;
    },
    droppedImageTitle: '格式浏览器无法渲染的图片，通常是 EMF/WMF 矢量图。',
    revisionCount(count: number): string {
      return `${count} 处修订标记`;
    },
    revisionTitle: '本文档仍带有修订痕迹。对比呈现的是全部修订被接受后的状态：插入已应用，删除已去除。',
    revisionBreakdown(insertions: number, deletions: number): string {
      return `插入 ${insertions} 处，删除 ${deletions} 处。`;
    },
    nativeGraphicsDetail(count: number): string {
      return `${count} 个 Word 自绘图形：图表、SmartArt、形状或文本框。转换器对这些不产生任何输出。`;
    },
    embeddedObjectDetail(count: number): string {
      return `${count} 个嵌入对象，例如内嵌的 Excel 表格、PDF 或 Visio 图——实体文件存在包内，文档里只留一张预览图。`;
    },
    embeddedObjectLabel(progId: string, title: string): string {
      const base = (String(progId).split('.')[0] ?? '').toLowerCase();
      let kind: string;
      switch (base) {
        case 'excel':
          kind = 'Excel 工作表';
          break;
        case 'word':
          kind = 'Word 文档';
          break;
        case 'powerpoint':
          kind = 'PowerPoint 幻灯片';
          break;
        case 'visio':
          kind = 'Visio 图';
          break;
        case 'equation':
          kind = '公式编辑器对象';
          break;
        case 'package':
          kind = '嵌入文件';
          break;
        case 'vml-image':
          kind = 'VML 图片';
          break;
        default:
          kind = '嵌入对象';
      }
      return title ? `${kind} — ${title}` : kind;
    },
    formulaDetail(count: number): string {
      return `${count} 个公式。它们连占位元素都不会留下，所以公式被改动也不会产生差异。`;
    }
  },
  imagePreview: {
    title: '图片对比',
    original: '基准',
    revised: '修订',
    similarity: '相似度',
    similarityHint: '根据视觉外观估算，不代表改动量。重要数字发生变化时也可能高度相似，请核对标红区域。',
    canvas: '图片画布',
    tools: '图片操作',
    difference: '差异叠加',
    differenceLayer: '叠加视图',
    differenceLayerDiff: '差异',
    differenceLayerHint: '在当前位置快速切换差异、基准与修订图（按住空格键可临时对比基准图）',
    differenceLegendChanged: '变更区域',
    differenceLegendRemoved: '已删除',
    differenceLegendPeek: '按住空格对比基准',
    differencePeeking: '正在对比基准图 · 松开空格返回差异',
    sideBySideHint: '返回并排对比',
    differenceHint: '在修订图上用红色标出变化区域',
    differenceLoading: '正在生成差异叠加…',
    differenceError: '暂时无法生成差异叠加，可返回并排视图核对原图。',
    scaledComparison: '两图尺寸不同，已等比例缩放后比较。',
    differentDimensions: '两图宽高比不同，保留原始比例并从左上角对齐。',
    reducedResolution: '大图叠加已降低分辨率，细小变化请在并排原图中核对。',
    zoom: '缩放',
    zoomIn: '放大',
    zoomOut: '缩小',
    actualSize: '原始尺寸（100%）',
    actualSizeHint: '原始尺寸 / 适应窗口',
    fit: '适应窗口',
    orientation: '旋转与翻转',
    rotateLeft: '向左旋转 90°',
    rotateRight: '向右旋转 90°',
    flipHorizontal: '水平翻转',
    flipVertical: '垂直翻转',
    resetView: '还原初始视图',
    resetHint: '清除旋转和翻转，并适应窗口',
    linked: '联动',
    linkViews: '联动图片操作',
    linkHint: '对齐缩放和位置，保留各自方向，并联动后续操作',
    unlinkHint: '关闭后，点击图片即可单独调整',
    keyboardHint: '方向键移动，+ 和 − 缩放，0 适应窗口，1 原始尺寸，R 和 Shift+R 旋转，H 和 V 翻转，Home 还原视图。',
    loading: '正在加载图片…',
    missing: { A: '基准中无此图', B: '修订中无此图' },
    unmatched: '未找到对应图片',
    unavailable: '此图片格式暂不支持预览',
    loadError: '图片未能加载，请关闭预览后重新加载文档。',
    counterpartUnavailable: {
      A: '基准侧的对应图片无法预览',
      B: '修订侧的对应图片无法预览'
    },
    status: {
      unchanged: '内容相同',
      revised: '已修改',
      moved: '仅位置变化',
      inserted: '新增',
      deleted: '删除',
      unmatched: '未匹配',
      uncompared: '未判定'
    }
  },
  diffNavigator: {
    exportPdf: '导出',
    exportPdfFileName: '比对结果',
    exportPdfHint: '将双栏比对保存为 PDF',
    preparingPdf: '正在准备 PDF…',
    exportPdfFailed: 'PDF 生成失败，请重试导出。',
    noDiffsTag: '无差异',
    noDiffsWithinScope: '已解析内容无差异',
    differenceCount(count: number): string {
      return `差异 ${count}`;
    },
    activeDifferenceCount(active: number, total: number): string {
      return `差异 ${active}/${total}`;
    },
    similarity: '文本相似度',
    similarityTitle: '基于当前归一化文本的编辑距离计算',
    modified: '修改',
    inserted: '新增',
    deleted: '删除',
    filterByKindTitle(kind: string): string {
      return `仅查看「${kind}」类型差异`;
    },
    clearFilterTitle: '再次点击显示全部差异',
    allFilteredDiffsIgnored: '当前筛选类型的差异已全部忽略',
    showAllDiffs: '显示全部',
    layoutNoiseFiltered(count: number): string {
      return `版面 ${count}`;
    },
    layoutNoiseTitle: '已从比对中排除的页眉、页脚、页码或重复版面文字。点击查看。',
    layoutNoiseDetailsTitle: '版面明细',
    layoutNoiseDetailsCount(count: number): string {
      return `${count} 条`;
    },
    layoutNoiseSide: {
      original: '基准文档',
      revised: '修订文档'
    },
    layoutNoiseReason: {
      hint: '页眉页脚',
      'page-number': '页码',
      'repeated-layout-text': '重复版面文字'
    },
    layoutNoiseSource: {
      native: '正文外'
    },
    tableHintSides: {
      original: '基准文档',
      revised: '修订文档'
    },
    tableHintMessages: {
      singleRowInserted(_tableNumber: number, rowLabel: string): string {
        return `修订表疑似新增第 ${rowLabel} 行。`;
      },
      singleRowDeleted(_tableNumber: number, rowLabel: string): string {
        return `修订表疑似缺少基准第 ${rowLabel} 行。`;
      },
      rowContentShift(_tableNumber: number, side: string, rowLabel: string): string {
        return `${side}第 ${rowLabel} 行附近疑似被拆到相邻行。`;
      },
      cellCountMismatch(_tableNumber: number, rowLabel: string): string {
        return `第 ${rowLabel} 行单元格数不一致。`;
      }
    },
    currentPositionAria(current: number, total: number): string {
      return `当前差异位置：${current} / ${total}`;
    },
    diffMapLabel: '差异地图',
    diffMapItem(index: number, kind: string): string {
      return `差异 ${index}：${kind}`;
    },
    difference: '差异',
    ignoredDiffs(count: number): string {
      return `忽略 ${count}`;
    },
    ignoredDetailsTitle: '已忽略差异',
    ignoredSelectedCount(count: number): string {
      return `已忽略 ${count} 项`;
    },
    ignoredDiffKind: {
      modified: '修改',
      inserted: '新增',
      deleted: '删除'
    },
    emptyDiffPreview: '无内容',
    ignoreHere: '忽略',
    ignoreHereTitle: '将此差异排除在审阅导航之外',
    unignoreHere: '恢复',
    unignoreHereTitle: '将此差异恢复到审阅导航',
    similarDiffsLabel: '批量处理',
    similarDiffs(count: number): string {
      return `相似项 ${count}`;
    },
    similarDiffsTitle(count: number): string {
      return `查看 ${count} 个相似差异`;
    },
    batchProcessTitle: '批量处理',
    similarCurrentLabel: '当前差异',
    similarScore(score: string): string {
      return `${score} 相似`;
    },
    selectedSimilar(selected: number, total: number): string {
      return `已选 ${selected}/${total}`;
    },
    viewSimilarDiff: '查看',
    selectAllSimilar: '全选',
    clearSimilarSelection: '清空',
    ignoreSelectedSimilar(count: number): string {
      return count === 0 ? '忽略' : `忽略 ${count} 项`;
    },
    selectCurrentDiff: '选择当前差异',
    selectSimilarDiff(index: number): string {
      return `选择相似差异 ${index}`;
    },
    restoreIgnored: '恢复全部',
    allDiffsIgnored: '当前差异已全部忽略',
    closeDetails: '关闭',
    previous: '上一处',
    next: '下一处',
    shortcutTitle(label: string, shortcut: string): string {
      return `${label}（${shortcut}）`;
    }
  }
};

export const messages = {
  en,
  'zh-CN': zhCN
} satisfies Record<Locale, I18nMessages>;

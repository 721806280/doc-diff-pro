import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import CompareToast from '@/components/CompareToast';
import DiffActionPopover from '@/components/DiffActionPopover';
import DiffMap from '@/components/DiffMap';
import DiffNavigator from '@/components/DiffNavigator';
import DocumentPane from '@/components/DocumentPane';
import ImagePreviewModal from '@/components/ImagePreviewModal';
import LocalProcessingStrip from '@/components/LocalProcessingStrip';
import MobilePaneSwitch from '@/components/MobilePaneSwitch';
import { ConfirmModal, SimilarDiffModal } from '@/components/ReviewModals';
import TableHintTip from '@/components/TableHintTip';
import { deploymentConfig } from '@/config/deploymentConfig';
import { readSavedUserSettings, type UserSettings, writeSavedUserSettings } from '@/config/userSettings';
import { useI18n } from '@/i18n';
import { useComparisonSession } from '@/hooks/useComparisonSession';
import { useAnimationFrameRef } from '@/hooks/useAnimationFrameRef';
import { useAutoClearNotice } from '@/hooks/useAutoClearNotice';
import { useSystemColorScheme } from '@/hooks/useSystemColorScheme';
import { useComparisonResultIndex } from '@/hooks/useComparisonResultIndex';
import { useComparisonLayout } from '@/hooks/useComparisonLayout';
import { useComparisonExport } from '@/hooks/useComparisonExport';
import { useDiffActionPosition } from '@/hooks/useDiffActionPosition';
import { useDocumentSession } from '@/hooks/useDocumentSession';
import type { DocDiffProState, ExternalDocumentMeta } from '@/services/externalDocumentApi';
import { useBindLatest, useLatestRef } from '@/hooks/useLatestRef';
import { usePaneScrollSync } from '@/hooks/usePaneScrollSync';
import { useRecompareOnSettingsChange } from '@/hooks/useRecompareOnSettingsChange';
import { useReviewShortcuts } from '@/hooks/useReviewShortcuts';
import { useReviewSummary } from '@/hooks/useReviewSummary';
import { useReviewActions } from '@/hooks/useReviewActions';
import { useTableStructureHint } from '@/hooks/useTableStructureHint';
import { useTimeoutRef } from '@/hooks/useTimeoutRef';
import type { DiffChangeKind, DiffSummary, IgnoredDiffItem } from '@/types/diff';
import type { PaneSide } from '@/types/document';
import { DIFF_ELEMENT_SELECTOR } from '@/utils/diffElementIndex';
import { resolveImagePreview, type ImagePreview } from '@/utils/imagePreview';
import {
  clearReviewClass,
  diffReviewId,
  diffReviewIndex,
  findActiveReviewIndex,
  firstReviewElement,
  setReviewClass
} from '@/utils/diffReview';
import { applyThemeVariables, clearThemeVariables, getThemeStyle } from '@/utils/themeColor';

/** Fraction of the viewport height kept above a focused difference. */
const FOCUS_VIEWPORT_OFFSET = 0.28;

function elementScrollTop(container: HTMLElement, element: HTMLElement): number {
  const containerRect = container.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  return elementRect.top - containerRect.top + container.scrollTop;
}

function alignElement(container: HTMLElement, element: HTMLElement, behavior: ScrollBehavior): number {
  const top =
    elementScrollTop(container, element) - container.clientHeight * FOCUS_VIEWPORT_OFFSET + element.offsetHeight / 2;
  container.scrollTo({ top, behavior });
  return top;
}

export default function App() {
  const { locale, messages: i18n } = useI18n();
  const [settings, setSettings] = useState<UserSettings>(readSavedUserSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [currentDiff, setCurrentDiff] = useState(0);
  const [diffKindFilter, setDiffKindFilter] = useState<DiffChangeKind | null>(null);
  const [mobilePane, setMobilePane] = useState<PaneSide>('A');
  const [ignoredDiffs, setIgnoredDiffs] = useState<Map<string, IgnoredDiffItem>>(new Map());
  const [similarOpen, setSimilarOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<ImagePreview | null>(null);
  const settingsResetNotice = useTimeoutRef();
  const mobilePaneFrame = useAnimationFrameRef();
  const paneA = useRef<HTMLDivElement>(null);
  const paneB = useRef<HTMLDivElement>(null);
  const { exportPdf, cancelExport, preparing: preparingPdf } = useComparisonExport();
  const preferredDiffActionElement = useRef<HTMLElement | null>(null);
  const latestCurrentDiff = useLatestRef(currentDiff);
  const latestImagePreview = useLatestRef(imagePreview);

  // These three hold collaborators that are created further down: the hooks
  // below depend on each other's output, so one side takes a ref up front and
  // binds it with useBindLatest once the other side exists.
  const clearDiffActionPositionRef = useRef<() => void>(() => undefined);
  const comparisonClearRef = useRef<() => void>(() => undefined);
  const externalGetStateRef = useRef<() => DocDiffProState>(() => ({
    ready: false,
    comparing: false,
    hasDocuments: false,
    hasResult: false,
    error: ''
  }));
  const externalMetaRef = useRef<ExternalDocumentMeta | undefined>(undefined);
  const resetTableHintRef = useRef<() => void>(() => undefined);

  const {
    themeColor,
    appearanceMode,
    ignoreSpaces,
    ignoreFullHalfWidth: ignoreWidth,
    syncScroll,
    showTableHints,
    showDiffMap,
    enableDiffIgnore,
    enableSimilarDiffs,
    similarDiffLevel
  } = settings;
  const systemAppearance = useSystemColorScheme(appearanceMode === 'auto' || deploymentConfig.showHeader);
  const appearance = appearanceMode === 'auto' ? systemAppearance : appearanceMode;
  const themeStyle = useMemo(() => getThemeStyle(themeColor, appearance), [appearance, themeColor]);

  const allowsLocalInput = deploymentConfig.documentInput !== 'external';
  const allowsExternalApi = deploymentConfig.documentInput !== 'local';

  const clearReviewState = useCallback(() => {
    cancelExport();
    setIgnoredDiffs(new Map());
    setSimilarOpen(false);
    setImagePreview(null);
    preferredDiffActionElement.current = null;
    resetTableHintRef.current();
    clearDiffActionPositionRef.current();
  }, [cancelExport]);

  useEffect(() => {
    document.title = i18n.app.documentTitle;
    document.documentElement.lang = locale;
  }, [i18n, locale]);

  useEffect(() => {
    applyThemeVariables(document.documentElement.style, themeStyle);
    return () => clearThemeVariables(document.documentElement.style);
  }, [themeStyle]);

  useEffect(() => {
    writeSavedUserSettings(settings);
  }, [settings]);

  const onBeforeDocumentChange = useCallback(() => {
    setImagePreview(null);
    comparisonClearRef.current();
  }, []);

  const handleExternalMeta = useCallback((meta: ExternalDocumentMeta | undefined) => {
    externalMetaRef.current = meta;
  }, []);

  const {
    documents,
    setDocuments,
    hasDocuments,
    ready,
    loadingSample,
    cancelLoading,
    handleFile,
    handleFilePair,
    externalEmit,
    loadSamples,
    resetDocuments,
    swapDocuments
  } = useDocumentSession({
    allowsExternalApi,
    i18n,
    maxSizeMb: deploymentConfig.maxDocxSizeMb,
    getStateRef: externalGetStateRef,
    onMeta: handleExternalMeta,
    onBeforeDocumentChange,
    onNotice: setNotice
  });

  const handleComparisonResult = useCallback(
    (result: DiffSummary) => {
      setDiffKindFilter(null);
      setCurrentDiff(result.total ? 1 : 0);
      setMobilePane('A');
      externalEmit('result', { summary: result, meta: externalMetaRef.current });
    },
    [externalEmit]
  );

  const { comparing, phase, cancelled, error, summary, runCompare, cancelCompare, clearComparison } =
    useComparisonSession({
      documents,
      i18n,
      ready,
      rules: settings,
      setDocuments,
      onClearReviewState: clearReviewState,
      onResult: handleComparisonResult,
      onNotice: setNotice
    });
  const hasComparisonResult = Boolean(documents.A.comparisonComplete && documents.B.comparisonComplete);
  const parsing = documents.A.status === 'parsing' || documents.B.status === 'parsing';
  const processing = parsing || comparing || loadingSample;
  // Avoid committing large provisional panes immediately before the engine
  // replaces them. A document opened on its own still gets a normal preview.
  const pendingComparison = !hasComparisonResult && (parsing || (ready && !cancelled && !error));
  const cancelProcessing = useCallback(() => {
    if (comparing) {
      cancelCompare();
      setNotice('');
    } else {
      cancelLoading();
      setNotice(i18n.app.notices.importCancelled);
    }
  }, [cancelCompare, cancelLoading, comparing, i18n]);
  const getExternalState = useCallback(
    () => ({
      ready,
      comparing,
      hasDocuments,
      hasResult: hasComparisonResult,
      error: error || documents.A.error || documents.B.error
    }),
    [ready, comparing, hasDocuments, hasComparisonResult, error, documents.A.error, documents.B.error]
  );
  useBindLatest(externalGetStateRef, getExternalState);
  const labelDiff = useCallback(
    (index: number, kind: DiffChangeKind) =>
      i18n.diffNavigator.diffMapItem(index, i18n.diffNavigator.ignoredDiffKind[kind]),
    [i18n]
  );
  const {
    diffIndex,
    items: diffMapItems,
    version: indexVersion,
    rebuild: rebuildResultIndex,
    remeasure: remeasureResultIndex,
    syncPaneFrom,
    clear: clearResultIndex
  } = useComparisonResultIndex({ paneA, paneB, total: summary.total, labelDiff });
  const { matchesFilter, visibleDiffMapItems } = useMemo(() => {
    if (!diffKindFilter) return { visibleDiffMapItems: diffMapItems };
    const items = diffMapItems.filter((item) => item.kind === diffKindFilter);
    const indices = new Set(items.map((item) => item.index));
    return { matchesFilter: (index: number) => indices.has(index), visibleDiffMapItems: items };
  }, [diffKindFilter, diffMapItems]);
  const {
    activate: onPaneActivate,
    onScroll: syncPaneScroll,
    refresh: refreshPaneSync,
    reset: resetPaneSync
  } = usePaneScrollSync({ enabled: syncScroll && hasComparisonResult, syncPaneFrom });
  const {
    position: diffActionPosition,
    schedule: scheduleDiffActionUpdate,
    measure: measureDiffAction,
    clear: clearDiffActionPosition
  } = useDiffActionPosition({
    currentDiff,
    enabled: enableDiffIgnore,
    hasComparisonResult,
    indexVersion,
    mobilePane,
    settingsOpen,
    diffIndex,
    preferredElement: preferredDiffActionElement
  });
  const {
    hint: tableHint,
    open: tableHintOpen,
    clearMarkers: clearTableHintMarkers,
    reset: resetTableHint,
    resolveFor: resolveTableHintFor,
    show: showTableHint,
    hide: hideTableHint,
    holdOpen: holdTableHintOpen
  } = useTableStructureHint({
    enabled: showTableHints,
    ignoreSpaces,
    ignoreFullHalfWidth: ignoreWidth,
    diffIndex,
    paneA,
    paneB
  });

  const comparisonClear = useCallback(() => {
    clearResultIndex();
    resetPaneSync();
    clearComparison();
    setDiffKindFilter(null);
    setCurrentDiff(0);
    setMobilePane('A');
    externalEmit('cleared', { meta: externalMetaRef.current });
  }, [clearComparison, clearResultIndex, externalEmit, resetPaneSync]);

  useBindLatest(clearDiffActionPositionRef, clearDiffActionPosition);
  useBindLatest(comparisonClearRef, comparisonClear);

  useEffect(() => {
    if (!error) return;
    externalEmit('error', { message: error, meta: externalMetaRef.current, phase: 'comparison' });
  }, [error, externalEmit]);
  useBindLatest(resetTableHintRef, resetTableHint);

  const clearNotice = useCallback(() => setNotice(''), []);
  useAutoClearNotice(notice, processing, clearNotice);

  const { ignoredDiffIds, ignoredList, ignoredIndices, activeCount, activePosition, currentReviewItem, similarItems } =
    useReviewSummary({
      summary,
      currentDiff,
      ignoredDiffs,
      diffIndex,
      indexVersion,
      matchesFilter,
      enableDiffIgnore,
      enableSimilarDiffs,
      similarDiffLevel
    });

  useRecompareOnSettingsChange({
    documents,
    ready,
    cancelled,
    rules: settings,
    notice: i18n.app.notices.settingsUpdated,
    onCompare: runCompare,
    onNotice: setNotice
  });

  const onComparisonLayoutChange = useCallback(() => {
    scheduleDiffActionUpdate();
    refreshPaneSync();
  }, [refreshPaneSync, scheduleDiffActionUpdate]);

  useComparisonLayout({
    paneA,
    paneB,
    hasComparisonResult,
    originalHtml: documents.A.highlightedHtml,
    revisedHtml: documents.B.highlightedHtml,
    rebuildResultIndex,
    remeasureResultIndex,
    onLayoutChange: onComparisonLayoutChange
  });

  const focusDiff = useCallback(
    (
      index: number,
      behavior: ScrollBehavior = 'smooth',
      preferredElement: HTMLElement | null = null,
      scroll = true
    ) => {
      if (scroll && latestImagePreview.current) return;
      clearReviewClass(diffIndex.current, 'focus-diff');
      clearTableHintMarkers();
      const group = diffIndex.current.get(diffReviewId(index));
      preferredDiffActionElement.current = preferredElement;
      clearDiffActionPosition();
      if (!group) return;
      setReviewClass(group, 'focus-diff', true);
      const targetA = firstReviewElement(group, 'A');
      const targetB = firstReviewElement(group, 'B');
      resolveTableHintFor(index, group);
      scheduleDiffActionUpdate();
      if (!scroll) return;
      const alignedTopA = paneA.current && targetA ? alignElement(paneA.current, targetA, behavior) : null;
      const alignedTopB = paneB.current && targetB ? alignElement(paneB.current, targetB, behavior) : null;
      resetPaneSync();
      if (targetA && targetB) return;
      if (syncScroll && alignedTopA !== null) syncPaneFrom('A', alignedTopA, behavior);
      else if (syncScroll && alignedTopB !== null) syncPaneFrom('B', alignedTopB, behavior);
    },
    [
      clearDiffActionPosition,
      clearTableHintMarkers,
      diffIndex,
      latestImagePreview,
      resolveTableHintFor,
      resetPaneSync,
      scheduleDiffActionUpdate,
      syncPaneFrom,
      syncScroll
    ]
  );

  useEffect(() => {
    const index = latestCurrentDiff.current;
    if (hasComparisonResult && index > 0 && indexVersion > 0) {
      focusDiff(index, 'auto', preferredDiffActionElement.current);
    }
  }, [focusDiff, hasComparisonResult, indexVersion, latestCurrentDiff]);

  useEffect(() => {
    if (!hasComparisonResult || indexVersion === 0) return;
    ignoredDiffIds.forEach((id) => setReviewClass(diffIndex.current.get(id), 'ignored-diff', true));
  }, [diffIndex, hasComparisonResult, ignoredDiffIds, indexVersion]);

  const closeSimilarDiffs = useCallback(() => setSimilarOpen(false), []);
  const clearNoActiveDiff = useCallback(() => {
    resetTableHint();
    preferredDiffActionElement.current = null;
    clearDiffActionPosition();
  }, [clearDiffActionPosition, resetTableHint]);
  const focusNavigatedDiff = useCallback(
    (index: number, behavior?: ScrollBehavior) => {
      const group = diffIndex.current.get(diffReviewId(index));
      if (group?.A.length && !group.B.length) setMobilePane('A');
      else if (group?.B.length && !group.A.length) setMobilePane('B');
      focusDiff(index, behavior);
    },
    [diffIndex, focusDiff]
  );
  const { locateDiff, moveDiff, ignoreDiffsById, restoreIgnored, restoreAllIgnored } = useReviewActions({
    summary,
    currentDiff,
    setCurrentDiff,
    ignoredDiffs,
    setIgnoredDiffs,
    diffIndex,
    matchesFilter,
    focusDiff: focusNavigatedDiff,
    onIgnore: closeSimilarDiffs,
    onNoActiveDiff: clearNoActiveDiff
  });

  const changeDiffKindFilter = useCallback(
    (kind: DiffChangeKind | null) => {
      const nextKind = kind === diffKindFilter ? null : kind;
      setDiffKindFilter(nextKind);
      if (currentDiff > 0 && !ignoredDiffIds.has(diffReviewId(currentDiff))) {
        if (!nextKind) return;
        if (diffMapItems.find((item) => item.index === currentDiff)?.kind === nextKind) {
          focusNavigatedDiff(currentDiff);
          return;
        }
      }

      const index = nextKind
        ? diffMapItems.find((item) => item.kind === nextKind && !ignoredDiffIds.has(diffReviewId(item.index)))?.index
        : findActiveReviewIndex(1, 1, summary.total, ignoredDiffIds);
      if (!index) {
        setCurrentDiff(0);
        clearReviewClass(diffIndex.current, 'focus-diff');
        clearNoActiveDiff();
      } else if (kind === null) {
        locateDiff(index);
      } else {
        // Keep focus on the filter button so it can be toggled with the keyboard.
        setCurrentDiff(index);
        focusNavigatedDiff(index);
      }
    },
    [
      clearNoActiveDiff,
      currentDiff,
      diffIndex,
      diffKindFilter,
      diffMapItems,
      focusNavigatedDiff,
      ignoredDiffIds,
      locateDiff,
      summary.total
    ]
  );

  const onDiffInteraction = useCallback(
    (event: React.MouseEvent | React.KeyboardEvent): void => {
      if ('key' in event && event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(DIFF_ELEMENT_SELECTOR) : null;
      const id = target?.dataset.diffId;
      if (!id) return;
      if ('key' in event) event.preventDefault();
      const index = diffReviewIndex(id);
      if (matchesFilter && !matchesFilter(index)) setDiffKindFilter(null);
      setCurrentDiff(index);
      focusDiff(index, 'smooth', target, !(event.target instanceof HTMLImageElement));
      showTableHint();
    },
    [focusDiff, matchesFilter, showTableHint]
  );

  const onImagePreview = useCallback(
    (side: PaneSide, image: HTMLImageElement): void => {
      resetPaneSync();
      // Stop pending smooth scrolling before opening the viewer.
      for (const pane of [paneA.current, paneB.current]) {
        pane?.scrollTo({ top: pane.scrollTop, left: pane.scrollLeft, behavior: 'instant' });
      }
      setImagePreview(
        resolveImagePreview(
          side,
          image,
          side === 'A' ? paneB.current : paneA.current,
          hasComparisonResult && !comparing
        )
      );
    },
    [comparing, hasComparisonResult, resetPaneSync]
  );

  const onPaneScroll = useCallback(
    (side: PaneSide): void => {
      if (latestImagePreview.current) return;
      scheduleDiffActionUpdate();
      syncPaneScroll(side);
    },
    [latestImagePreview, scheduleDiffActionUpdate, syncPaneScroll]
  );

  useReviewShortcuts({
    enabled: !settingsOpen && !similarOpen,
    canIgnore: enableDiffIgnore && currentDiff > 0,
    onPrevious: () => moveDiff(-1),
    onNext: () => moveDiff(1),
    onToggleIgnore: () => {
      const id = diffReviewId(currentDiff);
      if (ignoredDiffIds.has(id)) restoreIgnored(id);
      else ignoreDiffsById([id]);
    }
  });

  const changeMobilePane = useCallback(
    (side: PaneSide): void => {
      setMobilePane(side);
      onPaneActivate(side);
      mobilePaneFrame.schedule(() => {
        if (latestCurrentDiff.current > 0) focusDiff(latestCurrentDiff.current, 'auto');
      });
    },
    [focusDiff, latestCurrentDiff, mobilePaneFrame, onPaneActivate]
  );

  // Deferred so the notice lands after the settings panel has finished
  // applying the reset, which itself sets a notice.
  const announceSettingsReset = useCallback((): void => {
    settingsResetNotice.set(() => setNotice(i18n.app.notices.settingsReset), 0);
  }, [i18n, settingsResetNotice]);

  const [previousAvailable, nextAvailable] = useMemo(
    () => [
      findActiveReviewIndex(currentDiff - 1, -1, summary.total, ignoredDiffIds, matchesFilter) !== null,
      findActiveReviewIndex(currentDiff + 1, 1, summary.total, ignoredDiffIds, matchesFilter) !== null
    ],
    [currentDiff, ignoredDiffIds, matchesFilter, summary.total]
  );
  // Stable so the memoized navigator is not re-rendered by every scroll frame.
  const onPreviousDiff = useCallback(() => moveDiff(-1), [moveDiff]);
  const onNextDiff = useCallback(() => moveDiff(1), [moveDiff]);
  const onLocateIgnored = useCallback(
    (id: string) => {
      const index = diffReviewIndex(id);
      if (matchesFilter && !matchesFilter(index)) setDiffKindFilter(null);
      locateDiff(index);
    },
    [locateDiff, matchesFilter]
  );

  const changeSettings = useCallback(
    (nextSettings: UserSettings): void => {
      const disablesDiffIgnore = settings.enableDiffIgnore && !nextSettings.enableDiffIgnore;
      setSettings(nextSettings);
      if (!disablesDiffIgnore) return;
      restoreAllIgnored();
      setSimilarOpen(false);
      clearDiffActionPosition();
    },
    [clearDiffActionPosition, restoreAllIgnored, settings.enableDiffIgnore]
  );

  const onExportPdf = useCallback(() => {
    const chips = paneA.current?.closest('.app-container')?.querySelectorAll('.summary-strip .summary-chip');
    exportPdf(
      {
        panes: [
          {
            title: i18n.app.documents.A.title,
            name: documents.A.name,
            content: paneA.current?.querySelector<HTMLElement>('.docx-render-content') ?? null
          },
          {
            title: i18n.app.documents.B.title,
            name: documents.B.name,
            content: paneB.current?.querySelector<HTMLElement>('.docx-render-content') ?? null
          }
        ],
        summary: Array.from(chips ?? [], (chip) => chip.textContent?.trim())
          .filter(Boolean)
          .join(' · '),
        filter: diffKindFilter
      },
      () => setNotice(i18n.diffNavigator.exportPdfFailed)
    );
  }, [diffKindFilter, documents.A.name, documents.B.name, exportPdf, i18n]);

  const requestResetDocuments = useCallback(() => {
    if (hasDocuments) {
      setConfirmResetOpen(true);
      return;
    }
    resetDocuments();
  }, [hasDocuments, resetDocuments]);

  const confirmResetDocuments = useCallback(() => {
    setConfirmResetOpen(false);
    resetDocuments();
  }, [resetDocuments]);

  return (
    <div className="app-container" style={themeStyle as React.CSSProperties}>
      {deploymentConfig.showHeader && (
        <AppHeader
          canSwapDocuments={ready && !comparing}
          canResetDocuments={hasDocuments}
          showGithubLink={deploymentConfig.showGithubLink}
          settings={settings}
          systemAppearance={systemAppearance}
          onSettingsChange={changeSettings}
          onSwapDocuments={swapDocuments}
          onResetDocuments={requestResetDocuments}
          onSettingsReset={announceSettingsReset}
          onSettingsOpenChange={setSettingsOpen}
        />
      )}

      {!hasDocuments && (
        <LocalProcessingStrip
          showSamples={deploymentConfig.showSampleDocuments}
          loadingSample={loadingSample}
          onLoadSamples={() => void loadSamples()}
        />
      )}
      {cancelled && ready && (
        <div className="app-task-banner" role="status">
          <span>{hasComparisonResult ? i18n.app.cancelledWithResult : i18n.app.comparisonCancelled}</span>
          <button onClick={() => void runCompare(documents, true)}>{i18n.app.retryCompare}</button>
        </div>
      )}
      {error && (
        <div className="app-error-banner" role="alert">
          <span>{error}</span>
          <button onClick={() => void runCompare(documents, true)}>{i18n.app.retryCompare}</button>
        </div>
      )}

      {hasComparisonResult && (
        <DiffNavigator
          summary={summary}
          documents={documents}
          activeDiffCount={activeCount}
          activeDiffIndex={activePosition}
          diffKindFilter={diffKindFilter}
          onChangeDiffKind={changeDiffKindFilter}
          ignoredDiffs={ignoredList}
          canPrevious={previousAvailable}
          canNext={nextAvailable}
          onPrevious={onPreviousDiff}
          onNext={onNextDiff}
          onLocateIgnored={onLocateIgnored}
          onRestoreIgnored={restoreIgnored}
          onRestoreAllIgnored={restoreAllIgnored}
          canExportPdf={!processing}
          preparingPdf={preparingPdf}
          onExportPdf={onExportPdf}
        />
      )}

      {hasComparisonResult && <MobilePaneSwitch activePane={mobilePane} i18n={i18n} onChange={changeMobilePane} />}

      <main
        className={`workspace-container ${hasComparisonResult ? 'workspace-container--result' : ''}`}
        data-diff-filter={diffKindFilter ?? undefined}
      >
        <div className="workspace-floating-notices">
          <CompareToast
            message={phase ? i18n.app.comparePhases[phase] : processing ? i18n.app.importing : notice}
            comparing={processing}
            onCancel={processing ? cancelProcessing : undefined}
          />
          <TableHintTip
            hint={tableHint}
            open={tableHintOpen}
            i18n={i18n}
            onHoldOpen={holdTableHintOpen}
            onDismiss={hideTableHint}
          />
        </div>
        <DocumentPane
          side="A"
          document={documents.A}
          active={!hasComparisonResult || mobilePane === 'A'}
          hasResult={hasComparisonResult}
          comparing={comparing}
          pendingComparison={pendingComparison}
          pairReady={ready}
          allowFileInput={allowsLocalInput}
          paneRef={paneA}
          onFile={handleFile}
          onFilePair={allowsLocalInput && !hasDocuments ? handleFilePair : undefined}
          onScroll={onPaneScroll}
          onDiffInteraction={onDiffInteraction}
          onImagePreview={onImagePreview}
          onActivate={onPaneActivate}
        />
        <DiffMap
          items={visibleDiffMapItems}
          currentIndex={currentDiff}
          ignoredIndices={ignoredIndices}
          collapsed={!showDiffMap}
          i18n={i18n}
          onSelect={locateDiff}
        />
        <DocumentPane
          side="B"
          document={documents.B}
          active={!hasComparisonResult || mobilePane === 'B'}
          hasResult={hasComparisonResult}
          comparing={comparing}
          pendingComparison={pendingComparison}
          pairReady={ready}
          allowFileInput={allowsLocalInput}
          paneRef={paneB}
          onFile={handleFile}
          onFilePair={allowsLocalInput && !hasDocuments ? handleFilePair : undefined}
          onScroll={onPaneScroll}
          onDiffInteraction={onDiffInteraction}
          onImagePreview={onImagePreview}
          onActivate={onPaneActivate}
        />
      </main>

      <DiffActionPopover
        open={enableDiffIgnore && currentDiff > 0}
        position={diffActionPosition}
        label={`${i18n.diffNavigator.difference} #${currentDiff}`}
        ignored={ignoredDiffIds.has(diffReviewId(currentDiff))}
        similarCount={similarItems.length}
        i18n={i18n}
        onIgnore={() => ignoreDiffsById([diffReviewId(currentDiff)])}
        onRestore={() => restoreIgnored(diffReviewId(currentDiff))}
        onShowSimilar={() => setSimilarOpen(true)}
        onMeasure={measureDiffAction}
      />
      <SimilarDiffModal
        open={similarOpen}
        current={currentReviewItem}
        items={similarItems}
        onClose={() => setSimilarOpen(false)}
        onLocate={(id) => {
          setSimilarOpen(false);
          locateDiff(diffReviewIndex(id));
        }}
        onIgnore={ignoreDiffsById}
      />
      <ConfirmModal
        open={confirmResetOpen}
        title={i18n.app.confirmNewComparisonTitle}
        message={i18n.app.newComparisonConfirm}
        confirmLabel={i18n.app.confirmNewComparisonAction}
        cancelLabel={i18n.app.cancelAction}
        onConfirm={confirmResetDocuments}
        onCancel={() => setConfirmResetOpen(false)}
      />
      {imagePreview && (
        <ImagePreviewModal
          preview={imagePreview}
          fileNames={{ A: documents.A.name, B: documents.B.name }}
          onClose={() => setImagePreview(null)}
        />
      )}
    </div>
  );
}

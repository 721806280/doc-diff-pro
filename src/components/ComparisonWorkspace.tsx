import type { KeyboardEvent, MouseEvent, RefObject } from 'react';
import CompareToast from '@/components/CompareToast';
import DiffMap from '@/components/DiffMap';
import DocumentPane from '@/components/DocumentPane';
import TableHintTip from '@/components/TableHintTip';
import type { I18nMessages } from '@/i18n/messages';
import type { DiffChangeKind, DiffMapItem, DiffTableContextHint } from '@/types/diff';
import type { DocumentPair, PaneSide } from '@/types/document';

type ComparisonWorkspaceProps = {
  documents: DocumentPair;
  hasDocuments: boolean;
  hasComparisonResult: boolean;
  comparing: boolean;
  pendingComparison: boolean;
  ready: boolean;
  allowsLocalInput: boolean;
  mobilePane: PaneSide;
  diffKindFilter: DiffChangeKind | null;
  toastMessage: string;
  processing: boolean;
  tableHint: DiffTableContextHint | null;
  tableHintOpen: boolean;
  diffMapItems: DiffMapItem[];
  currentDiff: number;
  ignoredIndices: Set<number>;
  showDiffMap: boolean;
  paneA: RefObject<HTMLDivElement | null>;
  paneB: RefObject<HTMLDivElement | null>;
  i18n: I18nMessages;
  onCancelProcessing?: () => void;
  onHoldTableHintOpen: () => void;
  onDismissTableHint: () => void;
  onFile: (side: PaneSide, file: File) => Promise<void>;
  onFilePair?: (baseline: File, revised: File) => Promise<void>;
  onPaneScroll: (side: PaneSide) => void;
  onDiffInteraction: (event: MouseEvent | KeyboardEvent) => void;
  onImagePreview: (side: PaneSide, image: HTMLImageElement) => void;
  onPaneActivate: (side: PaneSide) => void;
  onSelectDiff: (index: number) => void;
};

export default function ComparisonWorkspace({
  documents,
  hasDocuments,
  hasComparisonResult,
  comparing,
  pendingComparison,
  ready,
  allowsLocalInput,
  mobilePane,
  diffKindFilter,
  toastMessage,
  processing,
  tableHint,
  tableHintOpen,
  diffMapItems,
  currentDiff,
  ignoredIndices,
  showDiffMap,
  paneA,
  paneB,
  i18n,
  onCancelProcessing,
  onHoldTableHintOpen,
  onDismissTableHint,
  onFile,
  onFilePair,
  onPaneScroll,
  onDiffInteraction,
  onImagePreview,
  onPaneActivate,
  onSelectDiff
}: ComparisonWorkspaceProps) {
  const filePairHandler = allowsLocalInput && !hasDocuments ? onFilePair : undefined;

  return (
    <main
      className={`workspace-container ${hasComparisonResult ? 'workspace-container--result' : ''}`}
      data-diff-filter={diffKindFilter ?? undefined}
    >
      <div className="workspace-floating-notices">
        <CompareToast message={toastMessage} comparing={processing} onCancel={onCancelProcessing} />
        <TableHintTip
          hint={tableHint}
          open={tableHintOpen}
          i18n={i18n}
          onHoldOpen={onHoldTableHintOpen}
          onDismiss={onDismissTableHint}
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
        onFile={onFile}
        onFilePair={filePairHandler}
        onScroll={onPaneScroll}
        onDiffInteraction={onDiffInteraction}
        onImagePreview={onImagePreview}
        onActivate={onPaneActivate}
      />
      <DiffMap
        items={diffMapItems}
        currentIndex={currentDiff}
        ignoredIndices={ignoredIndices}
        collapsed={!showDiffMap}
        i18n={i18n}
        onSelect={onSelectDiff}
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
        onFile={onFile}
        onFilePair={filePairHandler}
        onScroll={onPaneScroll}
        onDiffInteraction={onDiffInteraction}
        onImagePreview={onImagePreview}
        onActivate={onPaneActivate}
      />
    </main>
  );
}

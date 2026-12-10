import { useId, useState, useSyncExternalStore } from 'react';
import { useI18n } from '@/i18n';
import { getPwaState, installPwa, subscribeToPwa } from '@/services/pwa';

type Props = {
  showSamples: boolean;
  loadingSample: boolean;
  onLoadSamples: () => void;
};

export default function LocalProcessingStrip({ showSamples, loadingSample, onLoadSamples }: Props) {
  const { messages: i18n } = useI18n();
  const { install, offline, updateReady } = useSyncExternalStore(subscribeToPwa, getPwaState);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const helpId = useId();
  const offlineStatus = offline === 'idle' ? null : i18n.pwa.offline[offline];
  const status = updateReady ? i18n.pwa.updateReady : offlineStatus;
  const showHelp = install === 'ios' && showInstallHelp;

  if (!showSamples && !install && !status) return null;

  return (
    <div className="local-processing-strip">
      <span className="local-processing-strip__status">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3l7 3v5c0 4.6-2.8 8.1-7 10-4.2-1.9-7-5.4-7-10V6z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
        {i18n.app.localProcessingNotice}
      </span>
      {(install || showSamples) && (
        <div className="local-processing-strip__actions">
          {install === 'prompt' && (
            <button type="button" onClick={installPwa}>
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" />
              </svg>
              {i18n.pwa.install}
            </button>
          )}
          {install === 'ios' && (
            <button
              type="button"
              aria-expanded={showHelp}
              aria-controls={showHelp ? helpId : undefined}
              onClick={() => setShowInstallHelp(!showHelp)}
            >
              {i18n.pwa.addToHomeScreen}
            </button>
          )}
          {showSamples && (
            <button type="button" disabled={loadingSample} onClick={onLoadSamples}>
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                <path d="M14 3v5h5M9 13h6M9 17h4" />
              </svg>
              {loadingSample ? i18n.app.loadingSample : i18n.app.loadSample}
            </button>
          )}
        </div>
      )}
      {status && (
        <span className="local-processing-strip__pwa-status" role="status">
          {status}
        </span>
      )}
      {showHelp && (
        <p className="local-processing-strip__install-help" id={helpId}>
          {i18n.pwa.iosInstructions}
        </p>
      )}
    </div>
  );
}

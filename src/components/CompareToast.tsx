import { useI18n } from '@/i18n';
import styles from './CompareToast.module.css';

export default function CompareToast({
  message,
  comparing,
  onCancel
}: {
  message: string;
  comparing: boolean;
  onCancel?: () => void;
}) {
  const { messages: i18n } = useI18n();
  if (!message) return null;
  return (
    <div className={`compare-toast ${styles.toast}`} role="status" aria-live="polite" aria-atomic="true">
      <div className={`compare-toast-dot ${styles.dot} ${comparing ? '' : `done ${styles.done}`}`} />
      <span>{message}</span>
      {onCancel && (
        <button type="button" onClick={onCancel}>
          {i18n.app.cancelProcessing}
        </button>
      )}
    </div>
  );
}

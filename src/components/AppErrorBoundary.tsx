import { Component, type ErrorInfo, type ReactNode } from 'react';
import { readSavedUserSettings } from '@/config/userSettings';
import { useSystemColorScheme } from '@/hooks/useSystemColorScheme';
import { useI18n } from '@/i18n';
import { getThemeStyle } from '@/utils/themeColor';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Last line of defense for a render failure. Without it React unmounts the
 * whole tree and leaves a blank page with no explanation and no way back.
 * Documents live only in the crashed tree's memory, so the fallback says they
 * must be loaded again and offers a clean remount instead of pretending the
 * session can be resumed.
 */
export default class AppErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('DocDiff Pro stopped rendering.', error, info.componentStack);
  }

  private readonly restart = (): void => this.setState({ error: null });

  override render(): ReactNode {
    const { error } = this.state;
    return error ? <AppCrashFallback error={error} onRestart={this.restart} /> : this.props.children;
  }
}

function AppCrashFallback({ error, onRestart }: { error: Error; onRestart: () => void }) {
  const { messages: i18n } = useI18n();
  // The crashed app took its theme variables with it when it unmounted.
  const { themeColor, appearanceMode } = readSavedUserSettings();
  const systemAppearance = useSystemColorScheme(appearanceMode === 'auto');
  const appearance = appearanceMode === 'auto' ? systemAppearance : appearanceMode;
  const themeStyle = getThemeStyle(themeColor, appearance) as React.CSSProperties;

  return (
    <div className="app-container app-crash" style={themeStyle}>
      <div className="app-crash__panel" role="alert">
        <h1>{i18n.app.crash.title}</h1>
        <p>{i18n.app.crash.description}</p>
        {error.message && <pre className="app-crash__detail">{error.message}</pre>}
        <button type="button" onClick={onRestart}>
          {i18n.app.crash.restart}
        </button>
      </div>
    </div>
  );
}

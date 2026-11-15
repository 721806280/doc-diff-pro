import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '@/i18n';
import { messages } from '@/i18n/messages';
import { createRenderRegistry } from '@/test-utils/renderReact';
import AppErrorBoundary from './AppErrorBoundary';

const renders = createRenderRegistry();
const i18n = messages['zh-CN'];

let failure: unknown = null;

function Workspace() {
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- libraries do throw non-Error values.
  if (failure !== null) throw failure;
  return <main>workspace</main>;
}

beforeEach(() => {
  setLocale('zh-CN');
  // React reports the caught error itself; keep the expected noise out of the run.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  renders.cleanup();
  failure = null;
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('AppErrorBoundary', () => {
  it('renders its children while nothing fails', () => {
    const { host } = renders.render(
      <AppErrorBoundary>
        <Workspace />
      </AppErrorBoundary>
    );

    expect(host.querySelector('main')?.textContent).toBe('workspace');
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('replaces a crashed tree with a localized alert that carries the error detail', () => {
    failure = new Error('index out of range');
    const { host } = renders.render(
      <AppErrorBoundary>
        <Workspace />
      </AppErrorBoundary>
    );
    const alert = host.querySelector('[role="alert"]');

    expect(host.querySelector('main')).toBeNull();
    expect(alert?.querySelector('h1')?.textContent).toBe(i18n.app.crash.title);
    expect(alert?.textContent).toContain(i18n.app.crash.description);
    expect(alert?.querySelector('.app-crash__detail')?.textContent).toBe('index out of range');
    expect(console.error).toHaveBeenCalledWith('DocDiff Pro stopped rendering.', failure, expect.any(String));
  });

  it('describes a thrown non-Error value and omits an empty detail', () => {
    failure = 'worker gone';
    const thrownString = renders.render(
      <AppErrorBoundary>
        <Workspace />
      </AppErrorBoundary>
    );
    failure = new Error('');
    const blankMessage = renders.render(
      <AppErrorBoundary>
        <Workspace />
      </AppErrorBoundary>
    );

    expect(thrownString.host.querySelector('.app-crash__detail')?.textContent).toBe('worker gone');
    expect(blankMessage.host.querySelector('[role="alert"]')).not.toBeNull();
    expect(blankMessage.host.querySelector('.app-crash__detail')).toBeNull();
  });

  it('keeps the saved theme, which the crashed app cleared on unmount', () => {
    localStorage.setItem('doc-diff-settings', JSON.stringify({ themeColor: 'teal', appearanceMode: 'dark' }));
    failure = new Error('boom');
    const { host } = renders.render(
      <AppErrorBoundary>
        <Workspace />
      </AppErrorBoundary>
    );
    const container = host.querySelector<HTMLElement>('.app-crash');

    expect(container?.style.getPropertyValue('--color-scheme')).toBe('dark');
    expect(container?.style.getPropertyValue('--accent')).not.toBe('');
  });

  it('remounts the app on restart', () => {
    failure = new Error('boom');
    const { host } = renders.render(
      <AppErrorBoundary>
        <Workspace />
      </AppErrorBoundary>
    );

    failure = null;
    act(() => host.querySelector<HTMLButtonElement>('.app-crash button')?.click());

    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector('main')?.textContent).toBe('workspace');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPwaState, installPwa, startPwa, subscribeToPwa } from './pwa';

const version = 'app-release';
let meta: HTMLMetaElement;
let stop: ReturnType<typeof startPwa>;

function mockPlatform(userAgent = 'Desktop browser') {
  const displayMode = Object.assign(new EventTarget(), { matches: false });
  const worker = Object.assign(new EventTarget(), {
    state: 'activated',
    postMessage: vi.fn((_message: string, [port]: MessagePort[]) => {
      port?.postMessage(version);
      port?.close();
    })
  });
  const registration: EventTarget & Record<'active' | 'installing' | 'waiting', typeof worker | null> = Object.assign(
    new EventTarget(),
    { active: worker, installing: null, waiting: null }
  );
  const workers = Object.assign(new EventTarget(), {
    controller: null as typeof worker | null,
    register: vi.fn(async () => registration)
  });
  const browser = { userAgent, platform: '', maxTouchPoints: 0, standalone: false, serviceWorker: workers };
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => displayMode)
  );
  vi.stubGlobal('navigator', browser);
  return { browser, displayMode, registration, worker, workers };
}

function offerInstall() {
  const prompt = vi.fn().mockResolvedValue({ outcome: 'dismissed' });
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  window.dispatchEvent(event);
  return { event, prompt };
}

beforeEach(() => {
  meta = document.createElement('meta');
  meta.name = 'docdiff-release';
  meta.content = version;
  document.head.append(meta);
});

afterEach(() => {
  stop?.();
  stop = undefined;
  meta.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('PWA browser state', () => {
  it('does not register a worker from an ordinary build or insecure context', () => {
    const { workers } = mockPlatform();
    meta.remove();
    expect(startPwa()).toBeUndefined();
    document.head.append(meta);
    vi.stubGlobal('isSecureContext', false);
    expect(startPwa()).toBeUndefined();
    installPwa();
    expect(workers.register).not.toHaveBeenCalled();
  });

  it('distinguishes downloaded files from current-window control and checks the release again on reconnect', async () => {
    const { registration, worker, workers } = mockPlatform();
    registration.active = null;
    registration.installing = worker;
    worker.state = 'installing';
    const changed = vi.fn();
    const unsubscribe = subscribeToPwa(changed);
    try {
      stop = startPwa();
      await Promise.resolve();
      expect(getPwaState().offline).toBe('preparing');

      registration.installing = null;
      registration.active = worker;
      worker.state = 'activating';
      worker.dispatchEvent(new Event('statechange'));
      expect(getPwaState().offline).toBe('preparing');
      worker.state = 'activated';
      worker.dispatchEvent(new Event('statechange'));
      await vi.waitFor(() => expect(getPwaState().offline).toBe('nextLaunch'));

      workers.controller = worker;
      workers.dispatchEvent(new Event('controllerchange'));
      await vi.waitFor(() => expect(getPwaState().offline).toBe('ready'));
      expect(changed).toHaveBeenCalled();

      registration.waiting = worker;
      registration.dispatchEvent(new Event('updatefound'));
      expect(getPwaState().updateReady).toBe(true);
      worker.postMessage.mockImplementation((_message, [port]) => {
        port?.postMessage('older-release');
        port?.close();
      });
      window.dispatchEvent(new Event('online'));
      await vi.waitFor(() => expect(getPwaState().offline).toBe('unavailable'));
    } finally {
      unsubscribe();
    }
  });

  it('uses each prompt once and restores the entry when the browser offers another install', async () => {
    mockPlatform();
    stop = startPwa();
    const { event, prompt } = offerInstall();
    expect(event.defaultPrevented).toBe(true);
    expect(getPwaState().install).toBe('prompt');
    installPwa();
    installPwa();
    expect(prompt).toHaveBeenCalledOnce();
    expect(getPwaState().install).toBeNull();
    offerInstall();
    window.dispatchEvent(new Event('appinstalled'));
    expect(getPwaState().install).toBeNull();
    const reoffer = offerInstall();
    expect(getPwaState().install).toBe('prompt');
    installPwa();
    expect(reoffer.prompt).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(getPwaState().offline).toBe('nextLaunch'));
  });

  it('offers Apple install instructions until the app is standalone', async () => {
    const { browser, displayMode } = mockPlatform();
    browser.platform = 'MacIntel';
    browser.maxTouchPoints = 5;
    stop = startPwa();
    expect(getPwaState().install).toBe('ios');
    displayMode.matches = true;
    displayMode.dispatchEvent(new Event('change'));
    expect(getPwaState().install).toBeNull();
    displayMode.matches = false;
    browser.standalone = true;
    displayMode.dispatchEvent(new Event('change'));
    expect(getPwaState().install).toBeNull();
    await vi.waitFor(() => expect(getPwaState().offline).toBe('nextLaunch'));
  });

  it('reports registration and message failures without blocking the page', async () => {
    const { worker, workers } = mockPlatform();
    workers.register.mockRejectedValueOnce(new Error('registration failed'));
    stop = startPwa();
    await vi.waitFor(() => expect(getPwaState().offline).toBe('unavailable'));
    stop?.();
    worker.postMessage.mockImplementation(() => {
      throw new Error('worker disconnected');
    });
    stop = startPwa();
    await vi.waitFor(() => expect(getPwaState().offline).toBe('unavailable'));
  });
});

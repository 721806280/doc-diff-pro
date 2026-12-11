import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPwaUpdateReady, startPwa, subscribeToPwaUpdate } from './pwa';

let meta: HTMLMetaElement;
let stop: ReturnType<typeof startPwa>;

function mockPlatform() {
  const registration: EventTarget & Record<'active' | 'installing' | 'waiting', EventTarget | null> = Object.assign(
    new EventTarget(),
    { active: new EventTarget(), installing: null, waiting: null }
  );
  const workers = Object.assign(new EventTarget(), { register: vi.fn(async () => registration) });
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('navigator', { serviceWorker: workers });
  return { registration, workers };
}

beforeEach(() => {
  meta = document.createElement('meta');
  meta.name = 'docdiff-release';
  meta.content = 'app-release';
  document.head.append(meta);
});

afterEach(() => {
  stop?.();
  stop = undefined;
  meta.remove();
  vi.unstubAllGlobals();
});

describe('PWA browser state', () => {
  it('registers only from an opted-in secure page with worker support', () => {
    const { workers } = mockPlatform();
    meta.remove();
    expect(startPwa()).toBeUndefined();
    document.head.append(meta);
    vi.stubGlobal('isSecureContext', false);
    expect(startPwa()).toBeUndefined();
    expect(workers.register).not.toHaveBeenCalled();

    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', {});
    expect(startPwa()).toBeUndefined();
  });

  it('announces an update when its worker finishes installing', async () => {
    const { registration, workers } = mockPlatform();
    const changed = vi.fn();
    const unsubscribe = subscribeToPwaUpdate(changed);
    try {
      stop = startPwa();
      await Promise.resolve();
      expect(workers.register).toHaveBeenCalledWith(
        new URL(import.meta.env.BASE_URL + 'sw.js', window.location.href).href,
        { updateViaCache: 'none' }
      );
      const worker = new EventTarget();
      registration.installing = worker;
      registration.dispatchEvent(new Event('updatefound'));
      expect(isPwaUpdateReady()).toBe(false);

      registration.installing = null;
      registration.waiting = worker;
      worker.dispatchEvent(new Event('statechange'));
      expect(isPwaUpdateReady()).toBe(true);
      expect(changed).toHaveBeenCalledOnce();

      registration.active = worker;
      registration.waiting = null;
      workers.dispatchEvent(new Event('controllerchange'));
      expect(isPwaUpdateReady()).toBe(false);
      expect(changed).toHaveBeenCalledTimes(2);
    } finally {
      unsubscribe();
    }
  });

  it('keeps the update notice hidden when registration fails', async () => {
    const { workers } = mockPlatform();
    workers.register.mockRejectedValueOnce(new Error('registration failed'));
    stop = startPwa();
    await Promise.resolve();
    expect(isPwaUpdateReady()).toBe(false);
  });
});

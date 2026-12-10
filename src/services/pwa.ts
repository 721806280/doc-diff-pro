type InstallPrompt = Event & { prompt(): Promise<unknown> };
type InstallAction = 'prompt' | 'ios' | null;
type OfflineStatus = 'idle' | 'preparing' | 'nextLaunch' | 'ready' | 'unavailable';

type PwaState = {
  install: InstallAction;
  offline: OfflineStatus;
  updateReady: boolean;
};

const INITIAL_STATE: PwaState = { install: null, offline: 'idle', updateReady: false };
const listeners = new Set<() => void>();
let state = INITIAL_STATE;
let installPrompt: InstallPrompt | undefined;

export function subscribeToPwa(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPwaState(): PwaState {
  return state;
}

function updateState(change: Partial<PwaState>): void {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

export function installPwa(): void {
  const event = installPrompt;
  if (!event) return;
  installPrompt = undefined;
  updateState({ install: null });
  void event.prompt().catch(() => undefined);
}

export function startPwa(): (() => void) | undefined {
  const release = document.querySelector<HTMLMetaElement>('meta[name="docdiff-release"]')?.content;
  if (!release || !window.isSecureContext || window.top !== window || !('serviceWorker' in navigator)) return;

  const events = new AbortController();
  const { signal } = events;
  const standalone = window.matchMedia('(display-mode: standalone)');
  const appleMobile =
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let installed = false;

  function refreshInstall(): void {
    const appleStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const install =
      installed || standalone.matches || appleStandalone ? null : installPrompt ? 'prompt' : appleMobile ? 'ios' : null;
    updateState({ install });
  }

  standalone.addEventListener('change', refreshInstall, { signal });
  window.addEventListener(
    'beforeinstallprompt',
    (event) => {
      event.preventDefault();
      installed = false;
      installPrompt = event as InstallPrompt;
      refreshInstall();
    },
    { signal }
  );
  window.addEventListener(
    'appinstalled',
    () => {
      installed = true;
      installPrompt = undefined;
      refreshInstall();
    },
    { signal }
  );

  const workerUrl = new URL(import.meta.env.BASE_URL + 'sw.js', window.location.href);
  updateState({ offline: 'preparing' });
  refreshInstall();
  const workers = navigator.serviceWorker;
  void workers
    .register(workerUrl.href, { updateViaCache: 'none' })
    .then((registration) => {
      if (!signal.aborted) observeRegistration(workers, registration, release, signal);
    })
    .catch(() => {
      if (!signal.aborted) updateState({ offline: 'unavailable' });
    });

  return () => {
    events.abort();
    installPrompt = undefined;
    updateState(INITIAL_STATE);
  };
}

function observeRegistration(
  workers: ServiceWorkerContainer,
  registration: ServiceWorkerRegistration,
  release: string,
  signal: AbortSignal
): void {
  let check = 0;

  function refresh(): void {
    const currentCheck = ++check;
    const worker = registration.active;
    const updateReady = Boolean(worker && registration.waiting);
    if (worker?.state !== 'activated') {
      updateState({ updateReady, offline: worker || registration.installing ? 'preparing' : 'unavailable' });
      return;
    }
    updateState({ updateReady });
    void checkPrecache(worker).then((cachedRelease) => {
      if (signal.aborted || currentCheck !== check) return;
      const offline =
        cachedRelease === release ? (workers.controller === worker ? 'ready' : 'nextLaunch') : 'unavailable';
      updateState({ offline });
    });
  }

  function watchWorker(): void {
    const worker = registration.installing ?? registration.waiting ?? registration.active;
    worker?.addEventListener('statechange', refresh, { signal });
    refresh();
  }

  registration.addEventListener('updatefound', watchWorker, { signal });
  workers.addEventListener('controllerchange', refresh, { signal });
  window.addEventListener('online', refresh, { signal });
  window.addEventListener('focus', refresh, { signal });
  watchWorker();
}

function checkPrecache(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timeout = window.setTimeout(() => finish(null), 5000);
    function finish(release: string | null): void {
      window.clearTimeout(timeout);
      port1.close();
      resolve(release);
    }
    port1.onmessage = ({ data }: MessageEvent<unknown>) => finish(typeof data === 'string' ? data : null);
    try {
      worker.postMessage('docdiff:check-offline', [port2]);
    } catch {
      port2.close();
      finish(null);
    }
  });
}

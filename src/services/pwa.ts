const listeners = new Set<() => void>();
let updateReady = false;

export function subscribeToPwaUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isPwaUpdateReady(): boolean {
  return updateReady;
}

function setUpdateReady(ready: boolean): void {
  if (ready === updateReady) return;
  updateReady = ready;
  listeners.forEach((listener) => listener());
}

export function startPwa(): (() => void) | undefined {
  const release = document.querySelector<HTMLMetaElement>('meta[name="docdiff-release"]')?.content;
  if (!release || !window.isSecureContext || window.top !== window || !('serviceWorker' in navigator)) return;

  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const workers = navigator.serviceWorker;
  const workerUrl = new URL(import.meta.env.BASE_URL + 'sw.js', window.location.href);

  void workers
    .register(workerUrl.href, { updateViaCache: 'none' })
    .then((registration) => {
      if (signal.aborted) return;

      function refresh(): void {
        setUpdateReady(Boolean(registration.active && registration.waiting));
      }

      function watchWorker(): void {
        const worker = registration.installing ?? registration.waiting ?? registration.active;
        worker?.addEventListener('statechange', refresh, { signal });
        refresh();
      }

      registration.addEventListener('updatefound', watchWorker, { signal });
      workers.addEventListener('controllerchange', refresh, { signal });
      watchWorker();
    })
    .catch(() => undefined);

  return () => {
    lifecycle.abort();
    setUpdateReady(false);
  };
}

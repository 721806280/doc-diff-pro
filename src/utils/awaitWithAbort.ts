/** Stop waiting for a browser operation that has no native cancellation API. */
export async function awaitWithAbort<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  let onAbort: () => void = () => undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => {
      const reason: unknown = signal.reason;
      reject(
        reason instanceof Error || reason instanceof DOMException
          ? reason
          : new DOMException('Operation aborted', 'AbortError')
      );
    };
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([aborted, operation]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

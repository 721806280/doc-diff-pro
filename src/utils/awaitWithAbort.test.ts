import { describe, expect, it, vi } from 'vitest';
import { awaitWithAbort } from './awaitWithAbort';

describe('awaitWithAbort', () => {
  it.each([false, true])('removes its abort listener when an operation rejects: %s', async (fails) => {
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const error = new Error('Decode failed');
    const waiting = awaitWithAbort(fails ? Promise.reject(error) : Promise.resolve('decoded'), controller.signal);

    if (fails) await expect(waiting).rejects.toBe(error);
    else await expect(waiting).resolves.toBe('decoded');
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    controller.abort();
  });

  it.each([false, true])('cancels with a late operation rejection: %s', async (fails) => {
    const controller = new AbortController();
    let finish!: (value: string) => void;
    let fail!: (reason: unknown) => void;
    const operation = new Promise<string>((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
    const waiting = awaitWithAbort(operation, controller.signal);
    const reason = new DOMException('Export cancelled', 'AbortError');
    controller.abort(reason);
    await expect(waiting).rejects.toBe(reason);

    if (fails) fail(new Error('Late decode failure'));
    else finish('Late decode success');
    await Promise.resolve();
  });

  it('uses an already aborted signal and observes the operation rejection', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(awaitWithAbort(Promise.reject(new Error('Late failure')), controller.signal)).rejects.toBe(
      controller.signal.reason
    );
  });
});

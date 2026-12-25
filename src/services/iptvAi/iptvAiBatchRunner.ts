export function yieldToUiTurn(preferIdle = false): Promise<void> {
  if (preferIdle) {
    const g = globalThis as typeof globalThis & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof g.requestIdleCallback === 'function') {
      return new Promise((resolve) => {
        g.requestIdleCallback!(() => resolve(), { timeout: 60 });
      });
    }
  }
  if (typeof MessageChannel !== 'undefined') {
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        ch.port1.onmessage = null;
        resolve();
      };
      ch.port2.postMessage(undefined);
    });
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export type ChunkedWorkOptions = {
  batchSize?: number;
  frameBudgetMs?: number;
  preferIdle?: boolean;
  signal?: AbortSignal;
  onProgress?: (processed: number, total: number) => void;
};

/**
 * Processes large arrays (15,000+ items) in frame-budgeted async slices with AbortSignal
 * cancellation so the UI never hangs and stale runs stop immediately to save battery.
 */
export async function runChunkedWork<T>(
  items: readonly T[],
  processItem: (item: T, index: number) => void,
  options: ChunkedWorkOptions = {},
): Promise<{ aborted: boolean }> {
  const {
    batchSize = 1_500,
    frameBudgetMs = 8,
    preferIdle = false,
    signal,
    onProgress,
  } = options;

  const total = items.length;
  if (total === 0) return { aborted: false };
  if (signal?.aborted) return { aborted: true };

  const now = () =>
    typeof globalThis.performance?.now === 'function'
      ? globalThis.performance.now()
      : Date.now();

  let sliceStart = now();
  for (let i = 0; i < total; i += 1) {
    if ((i & 63) === 0 && signal?.aborted) {
      return { aborted: true };
    }
    processItem(items[i], i);

    const atBatchBoundary = (i + 1) % batchSize === 0;
    if (i + 1 < total && (atBatchBoundary || ((i & 127) === 127 && now() - sliceStart >= frameBudgetMs))) {
      onProgress?.(i + 1, total);
      await yieldToUiTurn(preferIdle);
      if (signal?.aborted) return { aborted: true };
      sliceStart = now();
    }
  }
  onProgress?.(total, total);
  return { aborted: false };
}

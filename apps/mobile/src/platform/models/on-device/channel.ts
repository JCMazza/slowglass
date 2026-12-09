/**
 * A single-consumer push → pull queue: the runtime pushes tokens from a native callback, the provider's
 * async generator pulls them. Unbounded on purpose: tokens arrive at tens per second and are consumed at
 * once; the reply is capped by maxOutputTokens. @complexity O(1) amortized per push and pull
 */
export class TokenChannel {
  private readonly buf: string[] = [];
  private head = 0;
  private closed = false;
  private wake: (() => void) | null = null;

  push(text: string): void {
    if (this.closed || text === '') return;
    this.buf.push(text);
    this.notify();
  }

  close(): void {
    this.closed = true;
    this.notify();
  }

  private notify(): void {
    const w = this.wake;
    this.wake = null;
    w?.();
  }

  /** The next token, or null once closed and drained. */
  async next(): Promise<string | null> {
    while (this.head >= this.buf.length) {
      if (this.closed) return null;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
    const t = this.buf[this.head] ?? '';
    this.head += 1;
    return t;
  }
}

/** One-at-a-time access to the loaded model (llama.cpp contexts serve one completion at a time). */
export class Mutex {
  private tail: Promise<void> = Promise.resolve();

  async lock(): Promise<() => void> {
    let release: () => void = () => undefined;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.tail;
    this.tail = prev.then(() => next);
    await prev;
    return release;
  }
}

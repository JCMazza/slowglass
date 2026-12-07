/**
 * Incremental SSE decoder (WHATWG event-stream subset): bytes in, complete `data` payloads out.
 * Handles chunk boundaries anywhere (inside a UTF-8 sequence, a line, or a CRLF pair).
 * Carries only the unterminated tail between calls.
 */
export class SseLines {
  private readonly decoder = new TextDecoder();
  private tail = '';
  private data: string[] = [];

  /**
   * Feeds one chunk; returns the payloads of every event completed by it (blank-line terminated).
   * Pass `final: true` once at end of stream to flush an unterminated last event.
   * @complexity time O(chunk) amortized space O(longest event)
   */
  feed(chunk: Uint8Array, final = false): readonly string[] {
    const text = this.tail + this.decoder.decode(chunk, { stream: !final });
    // A trailing CR may be the first half of a CRLF split across chunks: hold it back.
    const heldCr = !final && text.endsWith('\r');
    const lines = (heldCr ? text.slice(0, -1) : text).split(/\r\n|\r|\n/);
    // The last element is an incomplete line unless the chunk ended exactly on a newline.
    this.tail = final ? '' : `${lines.pop() ?? ''}${heldCr ? '\r' : ''}`;
    const out: string[] = [];
    for (const line of lines) this.line(line, out);
    if (final) this.dispatch(out);
    return out;
  }

  private line(line: string, out: string[]): void {
    if (line === '') this.dispatch(out);
    else if (line.startsWith('data:')) this.data.push(line.slice(line.startsWith('data: ') ? 6 : 5));
    // `event:`, `id:`, `retry:` and comments are ignored: payloads carry their own `type`.
  }

  private dispatch(out: string[]): void {
    if (this.data.length > 0) out.push(this.data.join('\n'));
    this.data = [];
  }
}

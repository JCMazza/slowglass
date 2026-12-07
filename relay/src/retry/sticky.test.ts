import { describe, expect, test } from 'vitest';
import { createSessionEscalations, SESSION_BOOK_TTL_MS } from './sticky';

const HOUR = 60 * 60 * 1000;

describe('escalated-session book', () => {
  test('SG-MODEL-041 a session that escalates again after its entry expired is sticky again', () => {
    const book = createSessionEscalations();
    book.add('iid', 's', 0);
    expect(book.has('iid', 's', SESSION_BOOK_TTL_MS)).toBe(true);
    expect(book.has('iid', 's', 13 * HOUR)).toBe(false);
    book.add('iid', 's', 13 * HOUR);
    expect(book.has('iid', 's', 13 * HOUR + 1)).toBe(true);
    expect(book.has('iid', 's', 25 * HOUR)).toBe(true);
  });

  test('SG-MODEL-041 re-adding a live entry never extends it', () => {
    const book = createSessionEscalations();
    book.add('iid', 's', 0);
    book.add('iid', 's', 11 * HOUR);
    expect(book.has('iid', 's', 12 * HOUR)).toBe(true);
    expect(book.has('iid', 's', 12 * HOUR + 1)).toBe(false);
  });

  test('SG-MODEL-041 a refreshed entry moves to the FIFO tail, so the oldest live one is evicted first', () => {
    const book = createSessionEscalations(2, 10);
    book.add('iid', 'a', 0);
    book.add('iid', 'b', 5);
    book.add('iid', 'a', 11); // a expired at 10: recorded again, behind b
    book.add('iid', 'c', 12); // at capacity: b is the oldest now
    expect(book.has('iid', 'a', 12)).toBe(true);
    expect(book.has('iid', 'b', 12)).toBe(false);
    expect(book.has('iid', 'c', 12)).toBe(true);
  });
});

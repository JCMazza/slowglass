import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { meetsTarget } from '../testing/a11y';
import { ThemeProvider } from '../theme/theme-provider';
import { TextField, type TextFieldHandle } from './text-field';
import { DRAFT_DEBOUNCE_MS, type DraftStore } from './use-draft';

function memoryStore(seed: Record<string, string> = {}): DraftStore & { readonly data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    load: jest.fn((k: string) => data.get(k) ?? null),
    save: jest.fn((k: string, t: string) => {
      data.set(k, t);
    }),
  };
}

/** Deterministic PRNG (mulberry32) so the model test replays exactly. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const field = () => screen.getByLabelText('Your letter');

test('SG-UI-014 SG-UI-015 the field is named by its visible label and is at least 44 pt tall', async () => {
  await render(<TextField label="Your letter" hint="Hollis reads every word." />);
  expect(meetsTarget(field(), { fullWidth: true })).toBe(true);
  expect(field().props['accessibilityHint']).toBe('Hollis reads every word.');
});

test('SG-UI-021 SPEC-029/P4 typed text survives errors, re-renders and prop changes (model test, seed 7)', async () => {
  const next = rng(7);
  let expected = '';
  let props = { error: null as string | null, softLimit: 40, hint: 'Hollis reads every word.' };
  const view = await render(
    <ThemeProvider pinned="lamplight">
      <TextField label="Your letter" {...props} />
    </ThemeProvider>,
  );
  for (let step = 0; step < 200; step += 1) {
    const r = next();
    if (r < 0.55) {
      expected += String.fromCharCode(97 + Math.floor(next() * 26));
      await fireEvent.changeText(field(), expected);
    } else if (r < 0.7) {
      props = { ...props, error: props.error === null ? 'The letter did not go.' : null };
    } else if (r < 0.85) {
      props = { ...props, softLimit: 10 + Math.floor(next() * 60) };
    } else {
      props = { ...props, hint: props.hint.length > 3 ? 'h' : 'Hollis reads every word.' };
    }
    await view.rerender(
      <ThemeProvider pinned={step % 2 === 0 ? 'daylight' : 'lamplight'}>
        <TextField label="Your letter" {...props} />
      </ThemeProvider>,
    );
    expect(field().props['value']).toBe(expected);
  }
});

test('SG-UI-022 SG-ERR-033 over the soft limit every character stays and the count shows', async () => {
  const long = 'x'.repeat(8_200);
  await render(<TextField label="Your letter" softLimit={8_000} countFrom={7_000} />);
  await fireEvent.changeText(field(), long);
  expect(field().props['value']).toHaveLength(8_200);
  expect(field().props['maxLength']).toBeUndefined();
  expect(screen.getByText('8,200 / 8,000')).toBeOnTheScreen();
});

test('the count stays hidden below countFrom', async () => {
  await render(<TextField label="Your letter" softLimit={100} />);
  await fireEvent.changeText(field(), 'short');
  expect(screen.queryByText(/\/ 100/u)).toBeNull();
});

test('SG-UI-023 SG-ERR-028 an error is an icon plus words, and the text is kept', async () => {
  const view = await render(<TextField label="Your letter" />);
  await fireEvent.changeText(field(), 'Dear Hollis');
  await view.rerender(<TextField label="Your letter" error="The letter did not go. It is safe here." />);
  expect(screen.getByText('The letter did not go. It is safe here.')).toBeOnTheScreen();
  expect(screen.getByTestId('skia-path', { includeHiddenElements: true })).toBeTruthy();
  expect(field().props['accessibilityHint']).toBe('The letter did not go. It is safe here.');
  expect(field().props['value']).toBe('Dear Hollis');
});

test('SG-ERR-020 the draft is saved within 300 ms of the last change, once', async () => {
  jest.useFakeTimers();
  const store = memoryStore();
  await render(<TextField label="Your letter" draft={{ key: 'pane', store }} />);
  await fireEvent.changeText(field(), 'Dear');
  await fireEvent.changeText(field(), 'Dear H');
  expect(store.save).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(DRAFT_DEBOUNCE_MS);
  });
  expect(store.save).toHaveBeenCalledTimes(1);
  expect(store.data.get('pane')).toBe('Dear H');
  jest.useRealTimers();
});

test('SG-ERR-022 a remounted field restores its draft', async () => {
  const store = memoryStore({ pane: 'Half a letter' });
  await render(<TextField label="Your letter" initialValue="ignored" draft={{ key: 'pane', store }} />);
  expect(field().props['value']).toBe('Half a letter');
});

test('SG-ERR-021 going to the background or unmounting flushes the draft at once', async () => {
  let listener: ((s: AppStateStatus) => void) | undefined;
  // AppState.addEventListener is already a jest.fn in the RN preset; override one call only.
  jest.mocked(AppState.addEventListener).mockImplementationOnce((_e, fn) => {
    listener = fn;
    return { remove: jest.fn() };
  });
  const store = memoryStore();
  const view = await render(<TextField label="Your letter" draft={{ key: 'k', store }} />);
  await fireEvent.changeText(field(), 'before the kill');
  await act(async () => {
    listener?.('background');
  });
  expect(store.data.get('k')).toBe('before the kill');
  await fireEvent.changeText(field(), 'and after');
  await view.unmount();
  expect(store.data.get('k')).toBe('and after');
});

test('SG-UI-021 SG-ERR-020 a new draft key saves the typed text under the old key and shows the new draft', async () => {
  jest.useFakeTimers();
  const store = memoryStore({ 'thread-b': 'A note for B' });
  const view = await render(<TextField label="Your letter" draft={{ key: 'thread-a', store }} />);
  await fireEvent.changeText(field(), 'Typed for A');
  // The same field is reused for another thread before the 300 ms save has fired.
  await view.rerender(<TextField label="Your letter" draft={{ key: 'thread-b', store }} />);
  await act(async () => {
    jest.advanceTimersByTime(DRAFT_DEBOUNCE_MS * 2);
  });
  expect(store.data.get('thread-a')).toBe('Typed for A');
  expect(store.data.get('thread-b')).toBe('A note for B');
  expect(field().props['value']).toBe('A note for B');
  // Typing now belongs to B only.
  await fireEvent.changeText(field(), 'A note for B, and more');
  await act(async () => {
    jest.advanceTimersByTime(DRAFT_DEBOUNCE_MS);
  });
  expect(store.data.get('thread-a')).toBe('Typed for A');
  expect(store.data.get('thread-b')).toBe('A note for B, and more');
  jest.useRealTimers();
});

test('SG-UI-021 text typed before a draft store is attached is kept and saved under the new key', async () => {
  jest.useFakeTimers();
  const store = memoryStore();
  const view = await render(<TextField label="Your letter" />);
  await fireEvent.changeText(field(), 'Typed early');
  await act(async () => {
    jest.advanceTimersByTime(DRAFT_DEBOUNCE_MS * 2);
  });
  await view.rerender(<TextField label="Your letter" draft={{ key: 'pane', store }} />);
  expect(field().props['value']).toBe('Typed early');
  expect(store.data.get('pane')).toBe('Typed early');
  jest.useRealTimers();
});

test('blur flushes; clear() is the only way text and draft are discarded', async () => {
  const store = memoryStore();
  const ref = createRef<TextFieldHandle>();
  await render(<TextField ref={ref} label="Your letter" draft={{ key: 'k', store }} />);
  await fireEvent.changeText(field(), 'kept');
  await fireEvent(field(), 'blur');
  expect(store.data.get('k')).toBe('kept');
  expect(ref.current?.value()).toBe('kept');
  await act(async () => {
    ref.current?.clear();
  });
  expect(field().props['value']).toBe('');
  expect(store.data.get('k')).toBe('');
});

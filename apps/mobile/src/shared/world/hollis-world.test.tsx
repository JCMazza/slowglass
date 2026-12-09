import { act, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { HollisWorld } from './hollis-world';

// The GL canvas cannot run in Jest: record the props it gets instead (SG-RIG-311).
const canvasProps: { readonly frameloop: unknown; readonly shadows: unknown }[] = [];
jest.mock('@react-three/fiber/native', () => ({
  Canvas: (props: { frameloop?: string; shadows?: unknown; children?: ReactNode }) => {
    canvasProps.push({ frameloop: props.frameloop, shadows: props.shadows });
    return null;
  },
  useFrame: () => undefined,
  useThree: () => undefined,
}));

const last = () => canvasProps[canvasProps.length - 1];

beforeEach(() => {
  canvasProps.length = 0;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined });
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('renders frames only while active and in the foreground [SG-RIG-311]', async () => {
  let emit: (s: AppStateStatus) => void = () => undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
    emit = handler;
    return { remove: () => undefined };
  });
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  const view = await render(<HollisWorld label="Hollis in his glasshouse" pose="sitting" />);
  expect(last()?.frameloop).toBe('always');
  await act(async () => {
    emit('background');
  });
  expect(last()?.frameloop).toBe('never');
  await act(async () => {
    emit('active');
  });
  expect(last()?.frameloop).toBe('always');
  await view.rerender(<HollisWorld active={false} label="Hollis in his glasshouse" pose="sitting" />);
  expect(last()?.frameloop).toBe('never');
});

test('is one labelled image for screen readers, with shadows on by default', async () => {
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => undefined });
  const view = await render(<HollisWorld label="Hollis in his glasshouse" testID="world" />);
  expect(screen.getByRole('image', { name: 'Hollis in his glasshouse' })).toBeOnTheScreen();
  expect(last()?.shadows).toBe('percentage');
  await view.rerender(<HollisWorld label="Hollis" shadows={false} testID="world" />);
  expect(last()?.shadows).toBe(false);
});

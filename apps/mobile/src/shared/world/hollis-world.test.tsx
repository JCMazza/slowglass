import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { HollisWorld } from './hollis-world';
import { TAP_SLOP_PX, useTap } from './use-tap';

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

test('screen readers reach the Hollis tap through the activate action [SG-RIG-312]', async () => {
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => undefined });
  const onHollisTap = jest.fn();
  await render(<HollisWorld label="Hollis" onHollisTap={onHollisTap} testID="world" />);
  const world = screen.getByTestId('world');
  expect(world.props['accessibilityActions']).toEqual([{ name: 'activate' }]);
  await fireEvent(world, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  expect(onHollisTap).toHaveBeenCalledTimes(1);
});

describe('a tap is one finger lifted near where it went down [SG-RIG-312]', () => {
  const touch = (pageX: number, pageY: number, { identifier = 1, elsewhere = 0 } = {}) => ({
    nativeEvent: {
      identifier,
      pageX,
      pageY,
      locationX: pageX - 10,
      locationY: pageY - 20,
      touches: Array(1 + elsewhere).fill({}),
    },
  });
  const setup = async () => {
    const onTap = jest.fn();
    const { result } = await renderHook(() => useTap(onTap));
    return { onTap, tap: result.current };
  };

  test('a still touch taps at its lift point in view coordinates, even with a thumb resting elsewhere', async () => {
    const { onTap, tap } = await setup();
    tap.onTouchStart(touch(50, 60, { elsewhere: 1 }) as never);
    tap.onTouchEnd(touch(54, 62, { elsewhere: 1 }) as never);
    expect(onTap).toHaveBeenCalledWith(44, 42);
  });

  test('a drag past the slop, a second finger on the view or a cancel is not a tap', async () => {
    const { onTap, tap } = await setup();
    tap.onTouchStart(touch(50, 60) as never);
    tap.onTouchMove(touch(50, 60 + TAP_SLOP_PX + 1) as never);
    tap.onTouchEnd(touch(50, 60) as never);
    tap.onTouchStart(touch(50, 60) as never);
    tap.onTouchStart(touch(80, 90, { identifier: 2 }) as never);
    tap.onTouchEnd(touch(80, 90, { identifier: 2 }) as never);
    tap.onTouchEnd(touch(50, 60) as never);
    tap.onTouchStart(touch(50, 60) as never);
    tap.onTouchCancel();
    tap.onTouchEnd(touch(50, 60) as never);
    expect(onTap).not.toHaveBeenCalled();
  });
});

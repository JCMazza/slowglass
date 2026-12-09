/**
 * A single-finger tap on a view: one touch that lifts within TAP_SLOP_PX of where it went down. Scrolls,
 * drags and multi-finger touches are not taps, so a scroll that starts on the scene never pokes Hollis.
 * @complexity every handler: time O(1), space O(1).
 */
import { useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';

/** How far a finger may wander (dp) and still count as a tap. */
export const TAP_SLOP_PX = 12;

interface TouchStart {
  readonly pageX: number;
  readonly pageY: number;
}

export interface TapHandlers {
  readonly onTouchStart: (e: GestureResponderEvent) => void;
  readonly onTouchMove: (e: GestureResponderEvent) => void;
  readonly onTouchEnd: (e: GestureResponderEvent) => void;
  readonly onTouchCancel: () => void;
}

/** Calls `onTap` with the lift point in the view's own coordinates. */
export function useTap(onTap: (locationX: number, locationY: number) => void): TapHandlers {
  const start = useRef<TouchStart | null>(null);
  const strayed = (e: GestureResponderEvent) => {
    const s = start.current;
    if (s === null || e.nativeEvent.touches.length > 1) return true;
    return Math.hypot(e.nativeEvent.pageX - s.pageX, e.nativeEvent.pageY - s.pageY) > TAP_SLOP_PX;
  };
  return {
    onTouchStart: (e) => {
      const single = e.nativeEvent.touches.length <= 1;
      start.current = single ? { pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY } : null;
    },
    onTouchMove: (e) => {
      if (strayed(e)) start.current = null;
    },
    onTouchEnd: (e) => {
      const ok = !strayed(e);
      start.current = null;
      if (ok) onTap(e.nativeEvent.locationX, e.nativeEvent.locationY);
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}

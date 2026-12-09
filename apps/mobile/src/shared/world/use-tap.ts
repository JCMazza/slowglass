/**
 * A single-finger tap on a view: one touch that lifts within TAP_SLOP_PX of where it went down. Scrolls,
 * drags and a second finger on the same view are not taps, so a scroll that starts on the scene never pokes
 * Hollis. Fingers elsewhere on the screen (a thumb resting on the edge) are ignored: only the first touch on
 * this view is followed, by its identifier.
 * @complexity every handler: time O(1), space O(1).
 */
import { useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';

/** How far a finger may wander (dp) and still count as a tap. */
export const TAP_SLOP_PX = 12;

interface TouchStart {
  readonly id: number;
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
  // Set when a second finger lands on this view mid-touch: the gesture is no longer a tap.
  const spoilt = useRef(false);
  const mine = (e: GestureResponderEvent) =>
    start.current !== null && e.nativeEvent.identifier === start.current.id;
  const wandered = (e: GestureResponderEvent, s: TouchStart) =>
    Math.hypot(e.nativeEvent.pageX - s.pageX, e.nativeEvent.pageY - s.pageY) > TAP_SLOP_PX;
  return {
    onTouchStart: (e) => {
      const { identifier, pageX, pageY } = e.nativeEvent;
      if (start.current === null) {
        start.current = { id: identifier, pageX, pageY };
        spoilt.current = false;
      } else spoilt.current = true;
    },
    onTouchMove: (e) => {
      const s = start.current;
      if (s !== null && mine(e) && wandered(e, s)) spoilt.current = true;
    },
    onTouchEnd: (e) => {
      const s = start.current;
      if (s === null || !mine(e)) return;
      const ok = !spoilt.current && !wandered(e, s);
      start.current = null;
      if (ok) onTap(e.nativeEvent.locationX, e.nativeEvent.locationY);
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}

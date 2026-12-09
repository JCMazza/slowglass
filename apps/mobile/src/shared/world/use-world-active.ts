/**
 * The two device signals the live world listens to: whether the app is in the foreground (no frames while it
 * is not) and whether the person asked the system to reduce motion.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

export function useForeground(): boolean {
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
    });
    return () => {
      sub.remove();
    };
  }, []);
  return foreground;
}

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (live) setReduce(on);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

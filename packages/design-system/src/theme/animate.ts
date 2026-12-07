/**
 * Runs a motion spec on an RN Animated value (SPEC-029 SG-UI-007, SG-UI-008). Springs are critically damped
 * and clamped; timings use non-overshooting bezier curves; fades are opacity only. Native driver throughout,
 * so primitives animate off the JS thread.
 */
import { Animated, Easing } from 'react-native';
import { EASING, springConfig, type MotionSpec } from '../tokens/motion';

export function animation(
  value: Animated.Value,
  toValue: number,
  spec: MotionSpec,
): Animated.CompositeAnimation {
  switch (spec.kind) {
    case 'spring':
      return Animated.spring(value, { toValue, ...springConfig(spec), useNativeDriver: true });
    case 'timing': {
      const [x1, y1, x2, y2] = EASING[spec.easing];
      return Animated.timing(value, {
        toValue,
        duration: spec.durationMs,
        easing: Easing.bezier(x1, y1, x2, y2),
        useNativeDriver: true,
      });
    }
    case 'fade':
      return Animated.timing(value, {
        toValue,
        duration: spec.durationMs,
        easing: (t: number) => t,
        useNativeDriver: true,
      });
  }
}

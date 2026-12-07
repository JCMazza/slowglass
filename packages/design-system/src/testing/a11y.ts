/**
 * Test-only accessibility checks (the repo's stand-in for a `toBeAccessible` matcher; STANDARDS §16).
 * A target counts the element's own min/explicit size plus its hitSlop.
 */
import { StyleSheet, type ViewStyle } from 'react-native';
import { MIN_TARGET } from '../tokens/space';

interface HostLike {
  readonly props: Readonly<Record<string, unknown>>;
}

function flat(el: HostLike): ViewStyle {
  const style: unknown = el.props['style'];
  return (StyleSheet.flatten(style as never) as ViewStyle | undefined) ?? {};
}

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

/** The smallest guaranteed side of the touch target, in points. */
function targetSize(el: HostLike): { readonly width: number; readonly height: number } {
  const s = flat(el);
  const slop = el.props['hitSlop'];
  const pad = typeof slop === 'number' ? slop * 2 : 0;
  return {
    width: Math.max(num(s.minWidth), num(s.width)) + pad,
    height: Math.max(num(s.minHeight), num(s.height)) + pad,
  };
}

/** True when both sides reach 44 pt; width may instead stretch with the row (`alignSelf`/flex rows). */
export function meetsTarget(el: HostLike, opts: { readonly fullWidth?: boolean } = {}): boolean {
  const { width, height } = targetSize(el);
  return height >= MIN_TARGET && (opts.fullWidth === true || width >= MIN_TARGET);
}

/**
 * The soft ring of time (SPEC-033 SG-RITUAL-204): a hairline circle that slowly fills with mint as the sit
 * goes on, with Hollis inside it. No numerals, no seconds, no "left": screen readers hear words only
 * ("Time together, about halfway"). @complexity O(1) per render.
 */
import { Canvas, Path } from '@shopify/react-native-skia';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../../shared/ui/index';
import { ringWords } from '../model/sit-copy';
import { ringStage } from '../model/sitting';

const STROKE = 12;

/** SVG path for the arc from 12 o'clock, clockwise, covering share `p` of the circle. */
function arcPath(c: number, r: number, p: number): string {
  const share = Math.min(1, Math.max(0, p));
  if (share <= 0) return '';
  if (share >= 0.9995) {
    return `M${String(c)} ${String(c - r)} A${String(r)} ${String(r)} 0 1 1 ${String(c)} ${String(c + r)} A${String(r)} ${String(r)} 0 1 1 ${String(c)} ${String(c - r)}`;
  }
  const a = -Math.PI / 2 + share * 2 * Math.PI;
  const x = (c + r * Math.cos(a)).toFixed(2);
  const y = (c + r * Math.sin(a)).toFixed(2);
  return `M${String(c)} ${String(c - r)} A${String(r)} ${String(r)} 0 ${share > 0.5 ? '1' : '0'} 1 ${x} ${y}`;
}

export interface TimeRingProps {
  readonly progress: number;
  readonly size: number;
  readonly children: ReactNode;
}

export function TimeRing({ progress, size, children }: TimeRingProps) {
  const { color } = useTheme();
  const c = size / 2;
  const r = c - STROKE;
  const track = arcPath(c, r, 1);
  const fill = arcPath(c, r, progress);
  return (
    <View
      style={[styles.root, { width: size, height: size }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={ringWords(ringStage(progress))}
      testID="time-ring"
    >
      <Canvas style={StyleSheet.absoluteFill}>
        <Path path={track} color={color.surface.sunken} style="stroke" strokeWidth={STROKE} />
        {fill === '' ? null : (
          <Path
            path={fill}
            color={color.accent.pigment}
            style="stroke"
            strokeWidth={STROKE}
            strokeCap="round"
          />
        )}
      </Canvas>
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
});

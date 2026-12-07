/**
 * Engraved line icons (art bible §8; SPEC-029 SG-UI-017, SG-UI-018). Paths are generated from
 * assets-src/icons by design/scripts/tokens.mjs and drawn with Skia, which the app already ships, so no SVG
 * runtime is added. The hairline is held at every size: on the 24-unit grid the stroke is 1.25 × 24 / size,
 * which the size/24 scale turns back into 1.25 pt.
 *
 * An icon without a label is decorative and hidden from screen readers; give it a label only when it carries
 * meaning on its own (an icon-only status, for example). IconButton labels the button, not the icon.
 */
import { Canvas, Group, Path } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/theme-provider';
import { toneColor, type TextTone } from '../primitives/text';
import { ICON_GRID, ICON_NAMES, ICON_PATHS, ICON_STROKE, type IconName } from './icons.generated';

const NAMES: ReadonlySet<string> = new Set(ICON_NAMES);

/** Narrow a string key (for example a Life Chapter manifest's `iconKey`, SPEC-027) to an IconName. O(1). */
export function isIconName(s: string): s is IconName {
  return NAMES.has(s);
}

/** Stroke width in grid units that renders as a 1.25 pt hairline at `size` points. */
export function hairlineFor(size: number): number {
  return (ICON_STROKE * ICON_GRID) / size;
}

export interface IconProps {
  readonly name: IconName;
  /** Points; default 24. */
  readonly size?: number;
  readonly tone?: TextTone;
  /** Accessible name when the icon means something on its own; omit for decorative icons. */
  readonly label?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function Icon({ name, size = 24, tone = 'primary', label, testID, style }: IconProps) {
  const theme = useTheme();
  const color = toneColor(theme, tone);
  const transform = useMemo(() => [{ scale: size / ICON_GRID }], [size]);
  const box = useMemo(() => ({ width: size, height: size }), [size]);
  const a11y =
    label === undefined
      ? {
          accessible: false,
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        }
      : { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: label };
  return (
    <View style={[box, style]} testID={testID} {...a11y}>
      <Canvas style={box} pointerEvents="none">
        <Group transform={transform}>
          <Path
            path={ICON_PATHS[name]}
            style="stroke"
            strokeWidth={hairlineFor(size)}
            strokeCap="round"
            strokeJoin="round"
            color={color}
          />
        </Group>
      </Canvas>
    </View>
  );
}

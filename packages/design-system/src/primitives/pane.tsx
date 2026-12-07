/**
 * Pane (a card) and Divider (SPEC-029 SG-UI-006). A Pane is a sheet of chalk paper on the glass ground, or a
 * lighter pane of bottle glass at night: a surface step and a hairline edge, never a drop shadow. A raised
 * Pane shows a second sheet peeking out beneath it.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colorAt } from '../tokens/colors';
import { PAPER_LAYERS, type Elevation } from '../tokens/elevation';
import { HAIRLINE, RADIUS, SPACE, type SpaceToken } from '../tokens/space';
import { useTheme } from '../theme/theme-provider';

export interface PaneProps {
  readonly children: ReactNode;
  readonly elevation?: Exclude<Elevation, 'ground'>;
  readonly padding?: SpaceToken;
  /** Name a group that screen readers should read as one item (a letter, a Field Note label). */
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function Pane({
  children,
  elevation = 'card',
  padding = 'lg',
  accessibilityLabel,
  testID,
  style,
}: PaneProps) {
  const theme = useTheme();
  const layer = PAPER_LAYERS[elevation];
  const surface = colorAt(theme.name, layer.surface);
  const edge = layer.edge === null ? undefined : colorAt(theme.name, layer.edge);
  const sheet = {
    backgroundColor: surface,
    borderColor: edge,
    borderWidth: edge === undefined ? 0 : HAIRLINE,
    padding: SPACE[padding],
  };
  const group =
    accessibilityLabel === undefined ? {} : { accessible: true, accessibilityLabel: accessibilityLabel };
  return (
    <View style={[{ paddingBottom: layer.underlay }, style]} testID={testID} {...group}>
      {layer.underlay > 0 ? (
        <View
          pointerEvents="none"
          style={[
            styles.underlay,
            { top: layer.underlay, bottom: 0, backgroundColor: surface, borderColor: edge },
          ]}
        />
      ) : null}
      <View style={[styles.sheet, sheet]}>{children}</View>
    </View>
  );
}

export interface DividerProps {
  /** Brass rules are for trust moments only (art bible §4.3). */
  readonly tone?: 'hairline' | 'brass';
  readonly spacing?: SpaceToken;
  readonly testID?: string;
}

/** A decorative rule; hidden from screen readers. */
export function Divider({ tone = 'hairline', spacing = 'md', testID }: DividerProps) {
  const theme = useTheme();
  const color = tone === 'brass' ? theme.color.trust.brass : theme.color.line.hairline;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
      style={{ backgroundColor: color, height: HAIRLINE, marginVertical: SPACE[spacing] }}
    />
  );
}

const styles = StyleSheet.create({
  sheet: { borderRadius: RADIUS.paper },
  underlay: {
    borderRadius: RADIUS.paper,
    borderWidth: HAIRLINE,
    left: SPACE.xs,
    position: 'absolute',
    right: SPACE.xs,
  },
});

/**
 * Token sheet for the dev gallery: every semantic colour with its hex and contrast on a card, spacing, radii,
 * paper layers, motion, scute swatches and ring inks. Read-only; values come straight from the tokens.
 */
import { StyleSheet, View } from 'react-native';
import { contrastRatio } from '../a11y/contrast';
import { Pane } from '../primitives/pane';
import { Text } from '../primitives/text';
import { useTheme } from '../theme/theme-provider';
import { ELEVATIONS } from '../tokens/elevation';
import { MOTION_TOKENS, motionFor } from '../tokens/motion';
import { RING_INKS, RING_QUIET, RING_REST, SCUTE_SWATCHES } from '../tokens/palette.generated';
import { HAIRLINE, RADIUS, SPACE } from '../tokens/space';
import { Section } from './gallery-frame';

function Chip({ hex, size = 32 }: { readonly hex: string; readonly size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        backgroundColor: hex,
        borderColor: theme.color.line.hairline,
        borderRadius: RADIUS.paper,
        borderWidth: HAIRLINE,
        height: size,
        width: size,
      }}
    />
  );
}

export function ColorTokens() {
  const theme = useTheme();
  const card = theme.color.surface.card;
  return (
    <Section title="Colour tokens">
      {Object.entries(theme.color).map(([group, values]) => (
        <Pane key={group} padding="md">
          <Text variant="label" tone="secondary">
            {group}
          </Text>
          {Object.entries(values).map(([name, hex]) => (
            <View key={name} style={styles.row}>
              <Chip hex={hex} />
              <Text variant="tabular" style={styles.grow}>{`${group}.${name}`}</Text>
              <Text
                variant="tabular"
                tone="secondary"
              >{`${hex} · ${contrastRatio(hex, card).toFixed(1)}:1`}</Text>
            </View>
          ))}
        </Pane>
      ))}
    </Section>
  );
}

export function ShapeTokens() {
  const theme = useTheme();
  return (
    <Section title="Spacing · radii · paper layers · motion">
      {Object.entries(SPACE).map(([k, v]) => (
        <View key={k} style={styles.row}>
          <View style={{ backgroundColor: theme.color.accent.pigment, height: 8, width: v }} />
          <Text variant="tabular">{`space.${k} ${String(v)} pt`}</Text>
        </View>
      ))}
      <View style={styles.wrap}>
        {Object.entries(RADIUS).map(([k, v]) => (
          <View
            key={k}
            style={[styles.radius, { borderColor: theme.color.line.control, borderRadius: Math.min(v, 24) }]}
          >
            <Text variant="tabular">{k}</Text>
          </View>
        ))}
      </View>
      {ELEVATIONS.filter((e) => e !== 'ground').map((e) => (
        <Pane key={e} elevation={e === 'card' || e === 'raised' ? e : 'card'}>
          <Text variant="body">{`Paper layer: ${e}`}</Text>
        </Pane>
      ))}
      {MOTION_TOKENS.map((m) => {
        const full = motionFor(m, false);
        const reduced = motionFor(m, true);
        return (
          <Text key={m} variant="tabular">
            {`motion.${m}: ${full.kind} ${String(full.durationMs)} ms → reduced ${reduced.kind} ${String(reduced.durationMs)} ms`}
          </Text>
        );
      })}
    </Section>
  );
}

export function ArtTokens() {
  return (
    <Section title="Scute swatches (24) · ring inks">
      <View style={styles.wrap}>
        {SCUTE_SWATCHES.map((s) => (
          <View key={s.id} style={styles.swatch}>
            <View style={styles.row}>
              <Chip hex={s.shadow} size={20} />
              <Chip hex={s.base} size={20} />
              <Chip hex={s.light} size={20} />
            </View>
            <Text variant="caption" tone="secondary">
              {s.name}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.wrap}>
        {[
          ...RING_INKS.map((r) => ({ id: r.id, hex: r.hex, name: r.name })),
          { id: 'quiet', hex: RING_QUIET, name: 'Quiet' },
          { id: 'rest', hex: RING_REST, name: 'Rest' },
        ].map((r) => (
          <View key={r.id} style={styles.swatch}>
            <Chip hex={r.hex} />
            <Text variant="caption" tone="secondary">
              {r.name}
            </Text>
          </View>
        ))}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: SPACE.sm },
  grow: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.md },
  radius: { alignItems: 'center', borderWidth: 1, height: 48, justifyContent: 'center', width: 72 },
  swatch: { gap: SPACE.xs, width: 96 },
});

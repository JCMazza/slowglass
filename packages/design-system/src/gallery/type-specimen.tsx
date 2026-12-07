/**
 * Type specimen and icon sheet for the dev gallery. Hollis writes in Newsreader; the person writes in
 * Instrument Sans; display lines are Instrument Serif (one per screen in the product, all of them here).
 */
import { StyleSheet, View } from 'react-native';
import { Icon } from '../icon/icon';
import { ICON_NAMES } from '../icon/icons.generated';
import { Pane } from '../primitives/pane';
import { Text } from '../primitives/text';
import { TYPE_SCALE, TYPE_VARIANTS, type TypeVariant } from '../tokens/type';
import { SPACE } from '../tokens/space';
import { Section } from './gallery-frame';

const SAMPLE: Readonly<Record<TypeVariant, string>> = {
  display: 'The Glasshouse',
  title: 'The Potting Shed',
  letterHeading: 'Dear Margaret,',
  letter:
    'The fern by the east pane has put out a new frond. I have decided to take this personally, as a compliment.',
  body: 'I finished the second book on the train. The ending was better than I expected.',
  action: 'Send letter',
  caption: 'Because you mentioned the train on Tuesday.',
  label: 'Field note',
  tabular: '07:40  12:15  19:05  1,234',
};

export function TypeSpecimen() {
  return (
    <Section title="Type scale">
      {TYPE_VARIANTS.map((v) => {
        const s = TYPE_SCALE[v];
        return (
          <View key={v} style={styles.specimen}>
            <Text variant={v}>{SAMPLE[v]}</Text>
            <Text variant="tabular" tone="tertiary">
              {`type.${v} · ${s.family} · ${String(s.size)}/${String(s.lineHeight)}${s.maxScale > 0 ? ` · max ${String(s.maxScale)}×` : ''}`}
            </Text>
          </View>
        );
      })}
      <Pane elevation="raised">
        <Text variant="letterHeading">Tuesday evening</Text>
        <Text variant="letter">{SAMPLE.letter}</Text>
        <Text variant="caption" tone="secondary">
          Hollis, by lamplight
        </Text>
      </Pane>
      <Pane>
        <Text variant="body">{SAMPLE.body}</Text>
      </Pane>
    </Section>
  );
}

export function IconSheet() {
  return (
    <Section title={`Engraved icons (${String(ICON_NAMES.length)})`}>
      <View style={styles.sizes}>
        {[16, 24, 32, 48].map((size) => (
          <Icon key={size} name="lamp" size={size} />
        ))}
      </View>
      <View style={styles.grid}>
        {ICON_NAMES.map((n) => (
          <View key={n} style={styles.cell}>
            <Icon name={n} />
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {n}
            </Text>
          </View>
        ))}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  specimen: { gap: SPACE.xs },
  sizes: { alignItems: 'flex-end', flexDirection: 'row', gap: SPACE.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  cell: { alignItems: 'center', gap: SPACE.xs, width: 76 },
});

/**
 * The reading card (SPEC-031 SG-ONBOARD-014): a keepsake-looking card in Hollis's voice, computed on the phone
 * by `readCard` from the stored answers only. Every line about the person restates an answer they picked;
 * the kind's title and remark are Hollis's own reading, not a claim about them. Its shell is coloured scute by scute from the person's answers,
 * so no two readings look quite alike.
 */
import { Canvas, Group, Path } from '@shopify/react-native-skia';
import { StyleSheet, View } from 'react-native';
import { isCopyKey, t } from '../../../shared/i18n/index';
import { Button, Heading, RADIUS, SPACE, Text, useTheme } from '../../../shared/ui/index';
import type { ReadingCard } from '../model/reading';
import { Frame } from './frame';
import { GRID, SCUTES } from './hollis-geometry';
import { kindColour } from './kind-colour';

const SHELL_W = 132;

/** The card line for one picked answer (catalogue key `card.note.<question>.<answer>`). */
function noteLine(q: string, a: string): string {
  const key = `card.note.${q}.${a}`;
  return isCopyKey(key) ? t(key) : '';
}
/** Only the dome: the top 112 of the 160-unit grid. */
const SHELL_BOX = { width: SHELL_W, height: (SHELL_W * 116) / GRID.width } as const;
const SHELL_SCALE = [{ scale: SHELL_W / GRID.width }];

function CardShell({ card }: { readonly card: ReadingCard }) {
  const { color } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('card.shell')} testID="card-shell">
      <Canvas style={SHELL_BOX} pointerEvents="none">
        <Group transform={SHELL_SCALE}>
          {SCUTES.map((d, i) => {
            const k = card.trail[i % card.trail.length] ?? card.kind;
            return (
              <Group key={d}>
                <Path path={d} color={kindColour(color, k)} style="fill" />
                <Path path={d} color={color.text.primary} style="stroke" strokeWidth={3} strokeJoin="round" />
              </Group>
            );
          })}
        </Group>
      </Canvas>
    </View>
  );
}

export interface ReadingCardScreenProps {
  readonly name: string;
  readonly card: ReadingCard;
  readonly onContinue: () => void;
}

export function ReadingCardScreen({ name, card, onContinue }: ReadingCardScreenProps) {
  const { color } = useTheme();
  const accent = kindColour(color, card.kind);
  return (
    <Frame testID="onboarding-card">
      <View
        style={[styles.card, { backgroundColor: color.surface.card, borderColor: color.text.primary }]}
        testID={`reading-card-${card.kind}`}
      >
        <View style={[styles.band, { backgroundColor: accent }]} />
        <View style={styles.inner}>
          <Text variant="label" tone="secondary">
            {t('card.eyebrow', { name })}
          </Text>
          <View style={styles.headRow}>
            <Heading level="display" style={styles.title}>
              {t(`card.${card.kind}.title`)}
            </Heading>
          </View>
          <View style={styles.shellRow}>
            <CardShell card={card} />
          </View>
          {card.notes.map(([q, a]) => (
            <Text variant="letter" key={q} testID={`card-note-${q}`}>
              {noteLine(q, a)}
            </Text>
          ))}
          {card.also === null ? null : (
            <Text variant="letter" testID="card-also">
              {t(`card.also.${card.also}`)}
            </Text>
          )}
          <Text variant="letter">{t(`card.${card.kind}.remark`)}</Text>
          <View style={[styles.rule, { backgroundColor: color.line.hairline }]} />
          <Text variant="letter" testID="card-letters">
            {t(`card.letters.${card.letters}`)}
          </Text>
          <Text variant="caption" tone="tertiary">
            {t('card.kept')}
          </Text>
        </View>
      </View>
      <Button label={t('card.continue', { name })} onPress={onContinue} testID="card-continue" />
    </Frame>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 3,
    borderRadius: RADIUS.control * 3,
    overflow: 'hidden',
    transform: [{ rotate: '-1.5deg' }],
    marginVertical: SPACE.md,
  },
  band: { height: SPACE.md },
  inner: { padding: SPACE.xl, gap: SPACE.md },
  headRow: { flexDirection: 'row' },
  title: { flexShrink: 1 },
  shellRow: { alignItems: 'center', paddingVertical: SPACE.sm },
  rule: { height: 2, borderRadius: RADIUS.round },
});

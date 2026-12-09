/**
 * The personality reading (SPEC-031 SG-ONBOARD-011..013): one question per screen, four big answer cards, and
 * a small shell whose wedges fill in with colour as questions are answered (no numerals on screen). The pick
 * is stored before the next question shows; a failed write keeps the person here with their pick marked.
 */
import { Canvas, Group, Path } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { isCopyKey, t } from '../../../shared/i18n/index';
import { Button, Heading, RADIUS, SPACE, Text, useTheme } from '../../../shared/ui/index';
import { kindsInOrder, QUESTIONS, type Answers, type Question } from '../model/reading';
import { Frame } from './frame';
import { fan } from './hollis-geometry';
import { HollisFigure } from './hollis-figure';
import { kindColour, slotColours } from './kind-colour';

const WEDGES = fan(QUESTIONS.length);

function answerLabel(q: string, a: string): string {
  const key = `reading.${q}.${a}`;
  return isCopyKey(key) ? t(key) : a;
}
const PROGRESS = { width: 100, height: 56 } as const;

function ShellProgress({ answers }: { readonly answers: Answers }) {
  const { color } = useTheme();
  const kinds = kindsInOrder(answers);
  return (
    <View
      style={styles.progress}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('reading.progress')}
      accessibilityValue={{ min: 0, max: QUESTIONS.length, now: kinds.filter((k) => k !== null).length }}
      testID="reading-progress"
    >
      <Canvas style={PROGRESS} pointerEvents="none">
        <Group>
          {WEDGES.map((d, i) => {
            const k = kinds[i] ?? null;
            return (
              <Group key={d}>
                <Path path={d} color={k === null ? color.surface.card : kindColour(color, k)} style="fill" />
                <Path path={d} color={color.text.primary} style="stroke" strokeWidth={2} strokeJoin="round" />
              </Group>
            );
          })}
        </Group>
      </Canvas>
    </View>
  );
}

function AnswerCard({
  label,
  pebble,
  selected,
  onPress,
  testID,
}: {
  readonly label: string;
  readonly pebble: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly testID: string;
}) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: color.surface.card,
          borderColor: selected ? color.accent.primary : color.line.hairline,
          borderWidth: selected ? 3 : 2,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
    >
      <View style={[styles.pebble, { backgroundColor: pebble, borderColor: color.text.primary }]} />
      <Text variant="action" style={styles.cardText}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface ReadingScreenProps {
  readonly name: string;
  readonly index: number;
  readonly answers: Answers;
  readonly onPick: (q: Question, answerId: string) => void;
  readonly onBack: () => void;
}

export function ReadingScreen({ name, index, answers, onPick, onBack }: ReadingScreenProps) {
  const { color } = useTheme();
  const pebbles = useMemo(() => slotColours(color), [color]);
  const q = QUESTIONS[Math.min(Math.max(index, 0), QUESTIONS.length - 1)] ?? QUESTIONS[0];
  return (
    <Frame testID={`onboarding-reading-${q.id}`}>
      <View style={styles.top}>
        <HollisFigure pose="idle" size={120} name={name} testID="reading-hollis" />
        <ShellProgress answers={answers} />
      </View>
      {index === 0 ? <Text variant="letter">{t('reading.intro', { name })}</Text> : null}
      <Heading level="title">{t(`reading.${q.id}.q`)}</Heading>
      <View style={styles.cards}>
        {q.answers.map((a, i) => (
          <AnswerCard
            key={a.id}
            label={answerLabel(q.id, a.id)}
            pebble={pebbles[i] ?? color.accent.primary}
            selected={answers[q.id] === a.id}
            onPress={() => {
              onPick(q, a.id);
            }}
            testID={`answer-${q.id}-${a.id}`}
          />
        ))}
      </View>
      {index > 0 ? (
        <Button label={t('reading.back')} variant="quiet" onPress={onBack} testID="reading-back" />
      ) : null}
    </Frame>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  progress: { width: PROGRESS.width, height: PROGRESS.height },
  cards: { gap: SPACE.md },
  card: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    borderRadius: RADIUS.control * 2,
  },
  pebble: {
    width: SPACE.xl + SPACE.xs,
    height: SPACE.xl + SPACE.xs,
    borderRadius: RADIUS.round,
    borderWidth: 2,
  },
  cardText: { flexShrink: 1 },
});

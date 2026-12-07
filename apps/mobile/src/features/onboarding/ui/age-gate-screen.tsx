/**
 * Age gate (SPEC-014 SG-AGE-001..005). The OS signal first; with no usable signal, a neutral question: year,
 * then month. No default year, no "you must be 18" hint, nothing that shows which answer passes. Only the
 * outcome leaves this screen; the typed year and month are dropped with its state.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AgeSignal } from '../../../shared/lib/index';
import { isCopyKey, t } from '../../../shared/i18n/index';
import { Button, Heading, SPACE, Text, TextField } from '../../../shared/ui/index';
import { gateFromDob, gateFromSignal, parseBirthYear, type AgeGateRecord } from '../model/age';
import { Frame } from './frame';

export interface AgeGateProps {
  readonly signal: AgeSignal;
  readonly now: () => Date;
  readonly onDecided: (rec: Omit<AgeGateRecord, 'checkedAt'>) => void;
}

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

function monthLabel(m: number): string {
  const key = `age.month.${String(m)}`;
  return isCopyKey(key) ? t(key) : String(m);
}

function MonthGrid({ onPick }: { readonly onPick: (m: number) => void }) {
  return (
    <View style={styles.months} testID="age-months">
      {MONTHS.map((m) => (
        <Button
          key={m}
          label={monthLabel(m)}
          variant="secondary"
          onPress={() => {
            onPick(m);
          }}
          style={styles.month}
          testID={`age-month-${String(m)}`}
        />
      ))}
    </View>
  );
}

function DobQuestion({ now, onDecided }: Omit<AgeGateProps, 'signal'>) {
  const [yearText, setYearText] = useState('');
  const [year, setYear] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (year !== null) {
    return (
      <Frame testID="onboarding-age-month">
        <Heading level="title">{t('age.monthTitle')}</Heading>
        <MonthGrid
          onPick={(month) => {
            onDecided({ gate: gateFromDob({ year, month }, now()), source: 'dob' });
          }}
        />
      </Frame>
    );
  }
  return (
    <Frame testID="onboarding-age-year">
      <Heading level="title">{t('age.title')}</Heading>
      <TextField label={t('age.yearLabel')} onChangeText={setYearText} error={problem} testID="age-year" />
      <Button
        label={t('age.next')}
        onPress={() => {
          const y = parseBirthYear(yearText, now());
          setProblem(y === null ? t('age.yearProblem') : null);
          setYear(y);
        }}
        testID="age-next"
      />
    </Frame>
  );
}

export function AgeGateScreen({ signal, now, onDecided }: AgeGateProps) {
  const [asked, setAsked] = useState<'checking' | 'none'>('checking');
  useEffect(() => {
    let live = true;
    void signal.request().then((s) => {
      if (!live) return;
      const gate = gateFromSignal(s);
      if (gate === null) setAsked('none');
      else onDecided({ gate, source: 'os' });
    });
    return () => {
      live = false;
    };
  }, [signal, onDecided]);
  if (asked === 'checking') {
    return (
      <Frame testID="onboarding-age-checking">
        <Text variant="body" tone="secondary">
          {t('age.checking')}
        </Text>
      </Frame>
    );
  }
  return <DobQuestion now={now} onDecided={onDecided} />;
}

const styles = StyleSheet.create({
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  month: { minWidth: 140, flexGrow: 1 },
});

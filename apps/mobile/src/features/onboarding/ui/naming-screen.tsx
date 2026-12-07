/** Naming Hollis (SPEC-030 SG-ONBOARD-005). An empty field keeps his name; at most 24 characters. */
import { useState } from 'react';
import { t } from '../../../shared/i18n/index';
import { Button, Heading, TextField } from '../../../shared/ui/index';
import { Frame } from './frame';

const NAME_LIMIT = 24;

/** Trimmed, at most 24 characters; empty → the current name. @complexity time O(n) */
export function cleanName(typed: string, fallback: string): string {
  const s = typed.trim().slice(0, NAME_LIMIT).trim();
  return s === '' ? fallback : s;
}

export function NamingScreen({
  name,
  onName,
}: {
  readonly name: string;
  readonly onName: (n: string) => void;
}) {
  const [typed, setTyped] = useState(name);
  return (
    <Frame testID="onboarding-naming">
      <Heading level="title">{t('naming.title')}</Heading>
      <TextField
        label={t('naming.label')}
        initialValue={name}
        onChangeText={setTyped}
        softLimit={NAME_LIMIT}
        hint={t('naming.hint')}
        testID="naming-field"
      />
      <Button
        label={t('naming.confirm')}
        onPress={() => {
          onName(cleanName(typed, name));
        }}
        testID="naming-confirm"
      />
    </Frame>
  );
}

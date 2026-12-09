/**
 * SitEntry: the home screen's way into a sit (SPEC-033). A plain design-system button; the caller decides
 * where it goes (`router.push('/sit')`), so this feature never imports the router.
 */
import { Button } from '../../../shared/ui/index';
import { sitCopy } from '../model/sit-copy';

export interface SitEntryProps {
  /** Hollis's name (the person may have renamed him). */
  readonly name: string;
  readonly onPress: () => void;
  readonly variant?: 'primary' | 'secondary' | 'quiet';
  readonly testID?: string;
}

export function SitEntry({ name, onPress, variant = 'secondary', testID = 'sit-entry' }: SitEntryProps) {
  return (
    <Button
      label={sitCopy('entry', { name })}
      hint={sitCopy('entryHint', { name })}
      variant={variant}
      onPress={onPress}
      testID={testID}
    />
  );
}

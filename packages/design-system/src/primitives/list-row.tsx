/**
 * ListRow (SPEC-029 SG-UI-014..016): one line in a settings list or a drawer. A pressable row is one button
 * whose name is its title and detail together; a static row is one readable group. The leading icon and the
 * chevron are decorative. Rows are at least 56 pt tall (above the 44 pt minimum) so two lines breathe.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icons.generated';
import { useTheme } from '../theme/theme-provider';
import { MIN_TARGET, SPACE } from '../tokens/space';
import { Text } from './text';

export const ROW_MIN_HEIGHT = 56;

export interface ListRowProps {
  readonly title: string;
  readonly detail?: string;
  readonly icon?: IconName;
  /** Makes the row a button and shows a chevron. */
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly hint?: string;
  readonly testID?: string;
}

interface BodyProps {
  readonly title: string;
  readonly detail: string | undefined;
  readonly icon: IconName | undefined;
  readonly chevron: boolean;
}

function Body({ title, detail, icon, chevron }: BodyProps) {
  return (
    <>
      {icon === undefined ? null : <Icon name={icon} tone="secondary" />}
      <View style={styles.text}>
        <Text variant="body">{title}</Text>
        {detail === undefined ? null : (
          <Text variant="caption" tone="secondary">
            {detail}
          </Text>
        )}
      </View>
      {chevron ? <Icon name="forward" size={20} tone="tertiary" /> : null}
    </>
  );
}

export function ListRow({ title, detail, icon, onPress, disabled = false, hint, testID }: ListRowProps) {
  const theme = useTheme();
  const name = detail === undefined ? title : `${title}, ${detail}`;
  if (onPress === undefined) {
    return (
      <View accessible accessibilityLabel={name} style={styles.row} testID={testID}>
        <Body title={title} detail={detail} icon={icon} chevron={false} />
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      {...(hint === undefined ? {} : { accessibilityHint: hint })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        pressed ? { backgroundColor: theme.color.surface.sunken } : null,
        disabled ? styles.inert : null,
      ]}
    >
      <Body title={title} detail={detail} icon={icon} chevron />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACE.md,
    minHeight: Math.max(ROW_MIN_HEIGHT, MIN_TARGET),
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.sm,
  },
  text: { flex: 1, gap: SPACE.hair },
  inert: { opacity: 0.5 },
});

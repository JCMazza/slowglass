/**
 * One plan on the brass plate (SPEC-033 SG-BILL-001). Both plans render through this one component with the
 * same look, so neither is louder: no "best value" tag, no preselection, no highlight. The billed amount is
 * the largest text; the note under it says how it is billed.
 */
import { Pressable, StyleSheet } from 'react-native';
import { MIN_TARGET, RADIUS, SPACE, Text, useTheme } from '../../../shared/ui/index';

export interface PlanButtonProps {
  readonly price: string;
  readonly note: string;
  readonly hint: string;
  readonly onPress: () => void;
  readonly disabled: boolean;
  readonly testID: string;
}

export function PlanButton({ price, note, hint, onPress, disabled, testID }: PlanButtonProps) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${price}. ${note}`}
      accessibilityHint={hint}
      accessibilityState={{ selected: false, disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.plan,
        {
          backgroundColor: pressed ? color.surface.sunken : color.surface.card,
          borderColor: color.line.control,
        },
      ]}
    >
      <Text variant="title">{price}</Text>
      <Text variant="caption" tone="secondary">
        {note}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  plan: {
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    gap: SPACE.xs,
    minHeight: MIN_TARGET,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
  },
});

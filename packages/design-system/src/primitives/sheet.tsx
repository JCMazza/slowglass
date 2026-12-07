/**
 * Sheet (SPEC-029 SG-UI-020, SG-UI-008; SPEC-025 SG-ERR-030). A sheet of paper slid up over the room. It
 * settles over 320 ms with no overshoot, or fades in over 200 ms under Reduce Motion. Screen-reader focus
 * moves to its title when it opens. The scrim, the close button and Android back all call `onClose`; the
 * caller decides what closing means (a sheet holding typed text keeps it, SPEC-025).
 */
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View,
} from 'react-native';
import { animation } from '../theme/animate';
import { useTheme } from '../theme/theme-provider';
import { motionFor } from '../tokens/motion';
import { HAIRLINE, RADIUS, SPACE } from '../tokens/space';
import { TYPE_SCALE } from '../tokens/type';
import { IconButton } from './button';
import { typeStyle, toneColor } from './text';

/** Points the sheet travels while it settles (art bible §9 page travel). */
export const SHEET_TRAVEL = 24;

export interface SheetProps {
  readonly visible: boolean;
  readonly title: string;
  readonly onClose: () => void;
  /** Accessible name of the close button (caller's copy, e.g. "Close"). */
  readonly closeLabel: string;
  readonly children: ReactNode;
  readonly testID?: string;
}

function useEntrance(visible: boolean, reduceMotion: boolean) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) {
      progress.setValue(0);
      return;
    }
    animation(progress, 1, motionFor('settle', reduceMotion)).start();
  }, [visible, reduceMotion, progress]);
  const translateY = reduceMotion
    ? 0
    : progress.interpolate({ inputRange: [0, 1], outputRange: [SHEET_TRAVEL, 0] });
  return { opacity: progress, translateY };
}

export function Sheet({ visible, title, onClose, closeLabel, children, testID }: SheetProps) {
  const theme = useTheme();
  const c = theme.color;
  const titleRef = useRef<ComponentRef<typeof RNText>>(null);
  const { opacity, translateY } = useEntrance(visible, theme.reduceMotion);
  useEffect(() => {
    if (!visible || titleRef.current === null) return;
    AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus');
  }, [visible]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      testID={testID === undefined ? undefined : `${testID}-modal`}
    >
      <View style={styles.root}>
        {/* The scrim is a pointer convenience; screen readers use the close button (one "Close", not two). */}
        <Pressable
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.surface.ground, opacity: 0.72 }]}
          testID={testID === undefined ? undefined : `${testID}-scrim`}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.panel,
            {
              backgroundColor: c.surface.card,
              borderColor: c.line.hairline,
              opacity,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.header}>
            <RNText
              ref={titleRef}
              accessibilityRole="header"
              allowFontScaling
              maxFontSizeMultiplier={TYPE_SCALE.title.maxScale}
              style={[
                typeStyle('title', theme.fontsLoaded),
                styles.title,
                { color: toneColor(theme, 'primary') },
              ]}
            >
              {title}
            </RNText>
            <IconButton icon="close" label={closeLabel} onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={styles.body}>{children}</ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    borderTopLeftRadius: RADIUS.paper,
    borderTopRightRadius: RADIUS.paper,
    borderWidth: HAIRLINE,
    maxHeight: '88%',
    paddingBottom: SPACE.xl,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACE.sm,
    paddingLeft: SPACE.xl,
    paddingRight: SPACE.sm,
    paddingTop: SPACE.md,
  },
  title: { flex: 1 },
  body: { gap: SPACE.md, paddingHorizontal: SPACE.xl, paddingTop: SPACE.sm },
});

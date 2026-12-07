/**
 * Dev gallery frame (SPEC-029 SG-UI-024; dev builds only). A themed scroll view with switches for Lamplight and
 * Reduce Motion, so the founder can review every token and primitive in both themes on one screen.
 */
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Toggle } from '../primitives/toggle';
import { Heading, Text } from '../primitives/text';
import { ThemeProvider, useTheme } from '../theme/theme-provider';
import { SPACE } from '../tokens/space';

export interface GalleryFrameProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly testID?: string;
  /** Start in lamplight (screenshots and tests). */
  readonly initialLamplight?: boolean;
}

function Body({
  title,
  children,
  lamplight,
  setLamplight,
  reduce,
  setReduce,
  testID,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly lamplight: boolean;
  readonly setLamplight: (v: boolean) => void;
  readonly reduce: boolean;
  readonly setReduce: (v: boolean) => void;
  readonly testID: string | undefined;
}) {
  const theme = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: theme.color.surface.ground }}
      contentContainerStyle={styles.content}
      testID={testID}
    >
      <Heading level="display">{title}</Heading>
      <Text variant="caption" tone="secondary">
        {`Theme: ${theme.name} · fonts ${theme.fontsLoaded ? 'loaded' : 'fallback'} · reduce motion ${String(theme.reduceMotion)}`}
      </Text>
      <View style={styles.controls}>
        <Toggle label="Lamplight" value={lamplight} onValueChange={setLamplight} testID="gallery-lamplight" />
        <Toggle label="Reduce Motion" value={reduce} onValueChange={setReduce} testID="gallery-reduce" />
      </View>
      {children}
    </ScrollView>
  );
}

export function GalleryFrame({ title, children, testID, initialLamplight = false }: GalleryFrameProps) {
  const [lamplight, setLamplight] = useState(initialLamplight);
  const [reduce, setReduce] = useState(false);
  return (
    <ThemeProvider pinned={lamplight ? 'lamplight' : 'daylight'} reduceMotion={reduce}>
      <Body
        title={title}
        lamplight={lamplight}
        setLamplight={setLamplight}
        reduce={reduce}
        setReduce={setReduce}
        testID={testID}
      >
        {children}
      </Body>
    </ThemeProvider>
  );
}

/** A labelled section inside the gallery. */
export function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" tone="secondary">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: SPACE.xl, padding: SPACE.xl, paddingTop: SPACE.xxxl },
  controls: { gap: SPACE.xs },
  section: { gap: SPACE.md },
});

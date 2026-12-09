/**
 * Dev gallery (owner W1): shared primitives plus a live readout of the scaffold — encrypted DB status
 * (cipher version proves SQLCipher is linked), registered model providers and the runtime.
 */
import { useState } from 'react';
import { Link } from 'expo-router';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDbStatus, useDeps, type DbState } from '../../src/shared/lib/index';
import { BRASS, CrisisLine, FoggedGlass, INK, INK_SOFT, PAPER } from '../../src/shared/ui/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

function dbLine(s: DbState): string {
  switch (s.status) {
    case 'opening':
      return 'opening…';
    case 'ready':
      return `SQLCipher ${s.db.cipherVersion} · schema v${String(s.db.schemaVersion)} · applied ${String(s.db.applied)}`;
    case 'failed':
      return `failed: ${s.code}`;
  }
}

function Row({
  label,
  value,
  testID,
}: {
  readonly label: string;
  readonly value: string;
  readonly testID: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} testID={testID}>
        {value}
      </Text>
    </View>
  );
}

function Thrower(): never {
  throw new Error('dev gallery: deliberate render error');
}

export default function Gallery() {
  const { modelProviderKinds } = useDeps();
  const db = useDbStatus();
  const [boom, setBoom] = useState(false);
  const newArch = 'nativeFabricUIManager' in globalThis;
  return (
    <ScrollView contentContainerStyle={styles.root} testID="dev-gallery">
      <Text accessibilityRole="header" style={styles.title}>
        Dev gallery
      </Text>
      <Row label="Encrypted DB" value={dbLine(db)} testID="gallery-db" />
      <Row label="Model providers" value={modelProviderKinds.join(', ')} testID="gallery-providers" />
      <Row
        label="Runtime"
        value={`${Platform.OS} ${String(Platform.Version)} · Fabric ${String(newArch)}`}
        testID="gallery-runtime"
      />
      <Link href="/spikes" style={styles.link} testID="open-dev-spikes">
        M0 spikes
      </Link>
      <Link href="/hollis-3d" style={styles.link} testID="open-dev-hollis-3d">
        Native 3D spike
      </Link>
      <Link href="/design" style={styles.link} testID="open-dev-design">
        Design tokens and type
      </Link>
      <Link href="/primitives" style={styles.link} testID="open-dev-primitives">
        Primitives
      </Link>
      <Link href="/rig-spike" style={styles.link} testID="open-dev-rig-spike">
        Rig spike
      </Link>
      <Text style={styles.section}>FoggedGlass</Text>
      <View style={styles.frame}>
        <FoggedGlass onRetry={() => undefined} testID="gallery-fogged" />
      </View>
      <Text style={styles.section}>CrisisLine</Text>
      <CrisisLine />
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setBoom(true);
        }}
        style={styles.button}
        testID="gallery-throw"
      >
        <Text style={styles.buttonText}>Throw a render error (tests the route boundary)</Text>
      </Pressable>
      {boom ? <Thrower /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: PAPER, padding: 24, paddingTop: 56 },
  title: { color: INK, fontSize: 28, marginBottom: 16 },
  row: { marginBottom: 12 },
  label: { color: INK_SOFT, fontSize: 13 },
  value: { color: INK, fontSize: 16 },
  section: { color: INK_SOFT, fontSize: 13, marginBottom: 8, marginTop: 16 },
  frame: { borderColor: BRASS, borderRadius: 8, borderWidth: 1, height: 320, overflow: 'hidden' },
  button: { borderColor: INK, borderRadius: 20, borderWidth: 1, marginTop: 24, padding: 12 },
  buttonText: { color: INK, textAlign: 'center' },
  link: { color: INK, fontSize: 16, marginBottom: 8, textDecorationLine: 'underline' },
});

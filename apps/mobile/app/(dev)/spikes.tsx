/**
 * M0 spikes screen (dev only; docs/spikes/M0-spikes.md). Each button runs one probe on the device and shows
 * content-free numbers. S1 needs `wrangler dev` on the host and `adb reverse tcp:8787 tcp:8787`.
 * Owner: W1 (seeded by O for M0).
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { runVectorSpike, useDeps, type SpikeReport } from '../../src/shared/lib/index';
import { INK, INK_SOFT, PAPER } from '../../src/shared/ui/index';
// Imported directly (not via the ui index) so Skia loads only on this dev screen.
import { RigSmoke } from '../../src/shared/ui/rig-smoke';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

const RELAY = 'http://localhost:8787';
const LONG_ASK =
  'Please tell me a long, gentle story about an evening in the glasshouse, at least 350 words, in plain prose.';

type Probe = () => Promise<SpikeReport>;

function Button({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.button} testID={testID}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function Report({ r }: { readonly r: SpikeReport }) {
  return (
    <View style={styles.report} testID={`spike-${r.id}`}>
      <Text style={styles.reportTitle}>
        {r.id} {r.pass ? 'PASS' : 'FAIL'}
      </Text>
      {r.lines.map((l) => (
        <Text key={l} style={styles.line}>
          {l}
        </Text>
      ))}
    </View>
  );
}

export default function Spikes() {
  const { devSpikes } = useDeps();
  const [reports, setReports] = useState<readonly SpikeReport[]>([]);
  const [busy, setBusy] = useState(false);
  const [rig, setRig] = useState(false);
  const run = (probe: Probe) => () => {
    if (busy) return;
    setBusy(true);
    void probe()
      .then((r) => {
        setReports((xs) => [r, ...xs]);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  if (devSpikes === null) return <Text style={styles.line}>Spikes run in dev builds only.</Text>;
  return (
    <ScrollView contentContainerStyle={styles.root} testID="dev-spikes">
      <Text accessibilityRole="header" style={styles.title}>
        M0 spikes {busy ? '· running…' : ''}
      </Text>
      <Button
        label="S1 SSE short turn"
        onPress={run(() => devSpikes.sse({ origin: RELAY, text: 'Good evening, Hollis.' }))}
        testID="run-s1"
      />
      <Button
        label="S1 SSE long turn"
        onPress={run(() => devSpikes.sse({ origin: RELAY, text: LONG_ASK }))}
        testID="run-s1-long"
      />
      <Button label="S2 SQLCipher keys" onPress={run(devSpikes.sqlcipher)} testID="run-s2" />
      <Button
        label="S-1 vector p95 at 10k"
        onPress={run(() => Promise.resolve(runVectorSpike()))}
        testID="run-s6"
      />
      <Button label="S7 ExecuTorch embedder" onPress={run(devSpikes.embedder)} testID="run-s7" />
      <Button
        label="Storage drill (throwaway keys)"
        onPress={run(devSpikes.storageDrill)}
        testID="run-storage-drill"
      />
      <Button label="Key-escrow drill" onPress={run(devSpikes.escrowDrill)} testID="run-escrow-drill" />
      <Button
        label={rig ? 'S5 rig: stop' : 'S5 Skia rig (10 s)'}
        onPress={() => {
          setRig((x) => !x);
        }}
        testID="run-s5"
      />
      {rig ? <RigSmoke /> : null}
      {reports.map((r, i) => (
        <Report key={`${r.id}-${String(reports.length - i)}`} r={r} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: PAPER, padding: 24, paddingTop: 56 },
  title: { color: INK, fontSize: 24, marginBottom: 12 },
  button: { borderColor: INK, borderRadius: 20, borderWidth: 1, marginBottom: 8, padding: 10 },
  buttonText: { color: INK, textAlign: 'center' },
  report: { borderColor: INK_SOFT, borderTopWidth: 1, marginTop: 12, paddingTop: 8 },
  reportTitle: { color: INK, fontSize: 16, marginBottom: 4 },
  line: { color: INK, fontSize: 13 },
});

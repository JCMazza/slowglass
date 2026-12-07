/**
 * Every primitive in its states, for the dev gallery (SPEC-029 A2–A5). The copy here is sample copy for review
 * only; product copy comes from the error-copy catalogue and i18n.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '../icon/icon';
import { Button, IconButton } from '../primitives/button';
import { ListRow } from '../primitives/list-row';
import { Divider, Pane } from '../primitives/pane';
import { Sheet } from '../primitives/sheet';
import { Heading, Text } from '../primitives/text';
import { TextField } from '../primitives/text-field';
import { Toggle } from '../primitives/toggle';
import { SPACE } from '../tokens/space';
import { Section } from './gallery-frame';

const noop = (): void => undefined;

export function ButtonsSection() {
  const [presses, setPresses] = useState(0);
  const bump = () => {
    setPresses((n) => n + 1);
  };
  return (
    <Section title="Buttons">
      <Button label="Send letter" icon="send" onPress={bump} testID="gallery-primary" />
      <Button label="Keep for later" variant="secondary" onPress={bump} />
      <Button label="Not now" variant="quiet" onPress={bump} />
      <Button label="Disabled" disabled onPress={noop} />
      <Button label="Posting…" busy onPress={noop} />
      <View style={styles.row}>
        <IconButton icon="close" label="Close" onPress={bump} />
        <IconButton icon="search" label="Search notes" onPress={bump} />
        <IconButton icon="more" label="More" onPress={bump} />
        <IconButton icon="share" label="Share" disabled onPress={noop} />
      </View>
      <Text variant="tabular" tone="secondary" testID="gallery-presses">{`Presses: ${String(presses)}`}</Text>
    </Section>
  );
}

export function SurfacesSection() {
  return (
    <Section title="Pane · Divider · ListRow">
      <Pane accessibilityLabel="A letter from Hollis, Tuesday">
        <Heading level="letterHeading">Tuesday</Heading>
        <Text variant="letter">The lamp is lit. The kettle is thinking about it.</Text>
        <Divider />
        <Text variant="caption" tone="secondary">
          Filed under: evenings
        </Text>
      </Pane>
      <Pane elevation="raised" padding="none">
        <ListRow title="Lamplight" detail="Follows the phone" icon="lamp" onPress={noop} />
        <Divider spacing="none" />
        <ListRow title="Field Notes" detail="42 notes" icon="cabinet" onPress={noop} />
        <Divider spacing="none" />
        <ListRow title="Version" detail="0.0.1" icon="info" />
      </Pane>
      <Pane>
        <Text variant="label" tone="trust">
          Pledge
        </Text>
        <Divider tone="brass" />
        <Text variant="body">Your notes stay on this phone.</Text>
      </Pane>
    </Section>
  );
}

export function ControlsSection() {
  const [sound, setSound] = useState(false);
  const [notes, setNotes] = useState(true);
  const [error, setError] = useState<string | null>(null);
  return (
    <Section title="Toggle · TextField">
      <Toggle label="Sound" description="Glass, pen and page sounds" value={sound} onValueChange={setSound} />
      <Toggle label="Notes on the doormat" value={notes} onValueChange={setNotes} />
      <Toggle label="Disabled" value={false} disabled onValueChange={noop} />
      <TextField
        label="A note for Hollis"
        placeholder="Write as much as you like"
        hint="Nothing you type is lost, even if something goes wrong."
        error={error}
        softLimit={60}
        countFrom={40}
        multiline
        testID="gallery-field"
      />
      <Button
        label={error === null ? 'Show an error' : 'Clear the error'}
        variant="secondary"
        onPress={() => {
          setError((e) => (e === null ? 'That did not save. Your words are still here.' : null));
        }}
      />
      <View style={styles.row}>
        <Icon name="rough-day" label="Rough day" tone="secondary" />
        <Text variant="body">Status with an icon and words</Text>
      </View>
    </Section>
  );
}

export function SheetSection() {
  const [open, setOpen] = useState(false);
  return (
    <Section title="Sheet">
      <Button
        label="Open a sheet"
        variant="secondary"
        onPress={() => {
          setOpen(true);
        }}
        testID="gallery-open-sheet"
      />
      <Sheet
        visible={open}
        title="Why that?"
        closeLabel="Close"
        onClose={() => {
          setOpen(false);
        }}
        testID="gallery-sheet"
      >
        <Text variant="body">Hollis mentioned the train because you wrote about it on Tuesday.</Text>
        <Text variant="caption" tone="secondary">
          From your letter, 3 December
        </Text>
        <Button
          label="Thank you"
          onPress={() => {
            setOpen(false);
          }}
        />
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: SPACE.sm },
});

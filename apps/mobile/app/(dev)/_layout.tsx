/**
 * Route group (dev) (owner W1): dev-only gallery and bench. Release builds redirect to the Bench.
 * The dev group loads the brand faces itself so the design gallery (SPEC-029 SG-UI-013) can show them before the
 * root layout does; a proposed root-layout change in the W1-S1 PR moves this up for the whole app.
 */
import { useFonts } from 'expo-font';
import { Redirect, Stack } from 'expo-router';
import { ThemeProvider, type FontFamily } from '../../../../packages/design-system/src/index';

/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment -- Metro resolves font assets only through static require() */
const FONTS: Readonly<Record<FontFamily, number>> = {
  'InstrumentSerif-Regular': require('../../assets/fonts/InstrumentSerif-Regular.ttf'),
  'InstrumentSerif-Italic': require('../../assets/fonts/InstrumentSerif-Italic.ttf'),
  'Newsreader16pt-Regular': require('../../assets/fonts/Newsreader16pt-Regular.ttf'),
  'Newsreader16pt-Italic': require('../../assets/fonts/Newsreader16pt-Italic.ttf'),
  'Newsreader16pt-Medium': require('../../assets/fonts/Newsreader16pt-Medium.ttf'),
  'Newsreader72pt-Medium': require('../../assets/fonts/Newsreader72pt-Medium.ttf'),
  'InstrumentSans-Regular': require('../../assets/fonts/InstrumentSans-Regular.ttf'),
  'InstrumentSans-Medium': require('../../assets/fonts/InstrumentSans-Medium.ttf'),
  'InstrumentSans-SemiBold': require('../../assets/fonts/InstrumentSans-SemiBold.ttf'),
};
/* eslint-enable @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment */

function DevStack() {
  // A face that fails to load leaves the fallback faces in place (SG-UI-013); the gallery says which it shows.
  const [loaded] = useFonts(FONTS);
  return (
    <ThemeProvider fontsLoaded={loaded}>
      <Stack screenOptions={{ headerShown: false }} />
    </ThemeProvider>
  );
}

export default function DevLayout() {
  if (!__DEV__) return <Redirect href="/" />;
  return <DevStack />;
}

/**
 * The brand faces for the whole app (SPEC-029 SG-UI-013), loaded once by the root layout. Mirrors the map in
 * app/(dev)/_layout.tsx (W1), which the W1-S1 PR proposed moving up to the root.
 */
import type { FontFamily } from './design-system';

/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment -- Metro resolves font assets only through static require() */
export const BRAND_FONTS: Readonly<Record<FontFamily, number>> = {
  'InstrumentSerif-Regular': require('../../../assets/fonts/InstrumentSerif-Regular.ttf'),
  'InstrumentSerif-Italic': require('../../../assets/fonts/InstrumentSerif-Italic.ttf'),
  'Newsreader16pt-Regular': require('../../../assets/fonts/Newsreader16pt-Regular.ttf'),
  'Newsreader16pt-Italic': require('../../../assets/fonts/Newsreader16pt-Italic.ttf'),
  'Newsreader16pt-Medium': require('../../../assets/fonts/Newsreader16pt-Medium.ttf'),
  'Newsreader72pt-Medium': require('../../../assets/fonts/Newsreader72pt-Medium.ttf'),
  'InstrumentSans-Regular': require('../../../assets/fonts/InstrumentSans-Regular.ttf'),
  'InstrumentSans-Medium': require('../../../assets/fonts/InstrumentSans-Medium.ttf'),
  'InstrumentSans-SemiBold': require('../../../assets/fonts/InstrumentSans-SemiBold.ttf'),
};
/* eslint-enable @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment */

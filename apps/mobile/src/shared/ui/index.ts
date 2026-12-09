/** Public API of `shared/ui` (imports no feature). Owner: W4 (ui with W1); seeded by M0. */
export { CrisisCard, CRISIS_ACTIONS, smsUrl, type CrisisCardProps } from './crisis-card';
export { CrisisLine, CRISIS_TEL } from './crisis-line';
export { DegradedCrisisLine } from './degraded-crisis-line';
export { FoggedGlass, type FoggedGlassProps } from './fogged-glass';
export { RootErrorBoundary } from './root-error-boundary';
export { RouteErrorBoundary } from './route-error-boundary';
export { StubScreen, type StubScreenProps } from './stub-screen';
export { BRASS, GLASS, INK, INK_SOFT, PAPER } from './theme';
export { BRAND_FONTS } from './brand-fonts';
export { NotebookClosed, NotebookOpening } from './notebook-closed';
export {
  animation,
  Button,
  Divider,
  Heading,
  Icon,
  ListRow,
  motionFor,
  Pane,
  RADIUS,
  SPACE,
  Text,
  TextField,
  ThemeProvider,
  Toggle,
  useTheme,
  type DraftStore,
  type TextFieldHandle,
} from './design-system';

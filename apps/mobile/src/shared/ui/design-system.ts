/**
 * The design system (SPEC-029) for the app. apps/mobile/package.json is O-owned and does not list
 * @slowglass/design-system yet, so the app reaches it by path, as the (dev) routes do. The W4-S1 PR proposes
 * the workspace dependency; then this one file becomes a package import.
 */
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
  type FontFamily,
  type TextFieldHandle,
} from '../../../../../packages/design-system/src/index';

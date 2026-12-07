/**
 * @slowglass/design-system (owner W1; SPEC-029). Tokens generated from design/palette.json, the type scale,
 * and accessible primitives. Code reads semantic tokens only, never pigment names or hex literals.
 * Dev-only gallery sections live behind the `@slowglass/design-system/gallery` entry.
 */
export { contrastRatio, luminance } from './a11y/contrast';
export { PRIMITIVE_PAIRS, type ContrastPair } from './a11y/pairs';
export { Icon, hairlineFor, isIconName, type IconProps } from './icon/icon';
export { ICON_LABELS, ICON_NAMES, type IconName } from './icon/icons.generated';
export {
  Button,
  BUTTON_VARIANTS,
  IconButton,
  type ButtonProps,
  type ButtonVariant,
  type IconButtonProps,
} from './primitives/button';
export { ListRow, type ListRowProps } from './primitives/list-row';
export { Divider, Pane, type DividerProps, type PaneProps } from './primitives/pane';
export { Sheet, type SheetProps } from './primitives/sheet';
export {
  Heading,
  HEADING_LEVELS,
  Text,
  TEXT_TONES,
  toneColor,
  typeStyle,
  type HeadingLevel,
  type HeadingProps,
  type TextProps,
  type TextTone,
} from './primitives/text';
export { TextField, type TextFieldHandle, type TextFieldProps } from './primitives/text-field';
export { Toggle, type ToggleProps } from './primitives/toggle';
export {
  DRAFT_DEBOUNCE_MS,
  useDraft,
  type DraftBinding,
  type DraftState,
  type DraftStore,
} from './primitives/use-draft';
export { animation } from './theme/animate';
export {
  selectTheme,
  ThemeProvider,
  useOsReduceMotion,
  useTheme,
  type Theme,
  type ThemeProviderProps,
} from './theme/theme-provider';
export {
  colorAt,
  COLORS,
  THEME_NAMES,
  type ColorGroup,
  type ColorKey,
  type ColorTokens,
  type ThemeName,
} from './tokens/colors';
export { ELEVATIONS, PAPER_LAYERS, type Elevation, type PaperLayer } from './tokens/elevation';
export {
  EASING,
  MOTION,
  MOTION_TOKENS,
  motionFor,
  REDUCED_FADE_MS,
  springConfig,
  type EasingName,
  type MotionSpec,
  type MotionToken,
} from './tokens/motion';
export {
  PALETTE_CONTRAST_PAIRS,
  PALETTE_VERSION,
  RING_INKS,
  RING_QUIET,
  RING_REST,
  SCUTE_SWATCHES,
} from './tokens/palette.generated';
export { HAIRLINE, MIN_TARGET, RADIUS, SPACE, type RadiusToken, type SpaceToken } from './tokens/space';
export {
  FALLBACK_FAMILY,
  FONT_FAMILIES,
  TYPE_SCALE,
  TYPE_VARIANTS,
  type FontFamily,
  type TypeSpec,
  type TypeVariant,
} from './tokens/type';

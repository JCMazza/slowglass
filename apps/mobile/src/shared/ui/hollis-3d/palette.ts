/**
 * Colours for the live 3D Hollis, taken from design/palette.json v0.2 (the colourful direction): butter-cream
 * ground, cobalt, mint, marigold, tomato and fig. three.js needs hex values, so the scene keeps its own small
 * map here; the app chrome around it reads the semantic tokens from the design system.
 */
/** Leaf-mint skin with a deeper mint for the feet. */
export const SKIN = '#8ED6A6';
export const SKIN_DARK = '#4FB485';
/** The seams between scutes: deep marigold-brown, like the horn lines of a real shell. */
export const SHELL_BASE = '#8A5A00';
export const SHELL_RIM = '#FFBE2E';
export const PLASTRON = '#FFE3A0';
export const EYE_WHITE = '#FFFDF5';
export const PUPIL = '#16302B';
export const CHEEK = '#F2879B';
/** The glasshouse: a warm sky, a mint lawn and pale cobalt glazing bars. */
export const SKY = '#FFE7A8';
export const GROUND = '#BDEBD0';
export const GROUND_EDGE = '#8FD9B0';
export const GLAZING = '#FFF8E4';
export const GLAZING_SHADE = '#F7D98A';
export const SHADOW = '#16302B';

const MARIGOLD = '#FFBE2E';
const TOMATO = '#F2583E';
const MINT = '#35B97C';
const LEAF = '#2E8F5E';
const FIG = '#B0306A';
const COBALT = '#4A6CF0';
const APRICOT = '#FF8E5A';
const BUTTER = '#FFD668';

/**
 * One colour per scute: 5 vertebral (front to back), then 4 left costal, then 4 right costal. Warm down the
 * spine, cool down the flanks, mirrored so the shell reads as one design. Each entry is distinct (the shell
 * test checks it); the mirrored pairs differ by one step of tint.
 */
export const SCUTE_COLOURS = [
  MARIGOLD,
  TOMATO,
  BUTTER,
  APRICOT,
  FIG,
  MINT,
  COBALT,
  LEAF,
  '#7FD3A8',
  '#3DC487',
  '#5A7BF5',
  '#289A63',
  '#8CDBB2',
] as const;

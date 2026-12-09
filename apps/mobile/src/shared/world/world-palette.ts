/**
 * Colours for the 3D world, from design/palette.json v0.2 (the colourful direction). three.js needs hex values,
 * so the scene keeps its own map; app chrome reads the semantic tokens from the design system instead.
 */
export const P = {
  butter: '#FFF3CF',
  chalk: '#FFFDF5',
  mint: '#35B97C',
  mintPale: '#BDEBD0',
  mintSoft: '#8FD9B0',
  leaf: '#2E8F5E',
  leafDeep: '#1F6B45',
  cobalt: '#2B50D6',
  cobaltDeep: '#1E3BA8',
  cobaltPale: '#9DB3F7',
  marigold: '#FFBE2E',
  marigoldPale: '#FFD668',
  horn: '#8A5A00',
  tomato: '#F2583E',
  tomatoDeep: '#B5301A',
  apricot: '#FF8E5A',
  fig: '#B0306A',
  blush: '#F2879B',
  ink: '#16302B',
  wood: '#C98B4E',
  woodDeep: '#9A6234',
  tile: '#FFE3A0',
  tileDark: '#F7C97A',
} as const;

/** Hollis: leaf-mint skin, a slightly deeper mint for the lids and feet, a cream belly. */
export const HOLLIS = {
  skin: '#8ED6A6',
  skinShade: '#6CC48F',
  feet: '#5DB985',
  nail: '#FFF3CF',
  belly: '#FFE3A0',
  rim: P.marigold,
  seam: '#1F6B45',
  eyeWhite: '#FFFDF5',
  iris: '#16302B',
  shine: '#FFFFFF',
  cheek: '#F79AAE',
  mouth: '#16302B',
} as const;

/**
 * One colour per scute: 5 vertebral (front to back), then 4 left costal, then 4 right costal. Warm down the
 * spine, mint and leaf down the flanks, one cobalt accent per side, mirrored so the shell reads as one design.
 */
export const SCUTES: readonly string[] = [
  P.marigold,
  P.apricot,
  P.marigoldPale,
  P.apricot,
  P.marigold,
  P.mint,
  '#4C7BF0',
  P.mint,
  P.leaf,
  P.mint,
  '#4C7BF0',
  P.mint,
  P.leaf,
];

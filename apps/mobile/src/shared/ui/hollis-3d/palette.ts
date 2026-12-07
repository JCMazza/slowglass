/**
 * Colours for the 3D spike tortoise (dev only). Bright on purpose: the spike asks whether a colourful,
 * toon-shaded Hollis can run natively, so this is not the gouache palette.
 */
export const SKIN = '#7BC96F';
export const SKIN_DARK = '#4FA35A';
export const SHELL_BASE = '#3F4E7A';
export const SHELL_RIM = '#FFD36E';
export const PLASTRON = '#FFE9A8';
export const EYE_WHITE = '#FFFFFF';
export const PUPIL = '#2B2A26';
export const CHEEK = '#FF9BB3';
export const GROUND = '#BFE8C9';
export const SKY = '#FFE9C7';
export const SHADOW = '#2B2A26';

/** One colour per scute: 5 vertebral (front to back), then 4 left costal, then 4 right costal. */
export const SCUTE_COLOURS = [
  '#FF6B6B',
  '#FF9F43',
  '#FECA57',
  '#1DD1A1',
  '#48DBFB',
  '#5F27CD',
  '#FF9FF3',
  '#00D2D3',
  '#F368E0',
  '#54A0FF',
  '#FFB8B8',
  '#C4E538',
  '#A29BFE',
] as const;

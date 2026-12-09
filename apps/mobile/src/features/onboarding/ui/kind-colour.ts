/** Colour per reading kind and per answer slot (SPEC-031). Semantic theme tokens only, never hex. */
import type { useTheme } from '../../../shared/ui/index';
import type { Kind } from '../model/reading';

type Colors = ReturnType<typeof useTheme>['color'];

export function kindColour(c: Colors, kind: Kind): string {
  switch (kind) {
    case 'lamp':
      return c.emphasis.fig;
    case 'fern':
      return c.accent.pigment;
    case 'heron':
      return c.accent.primary;
    case 'kettle':
      return c.ritual.shotDay;
  }
}

/** Pebble colours for the four answer cards, by position (so a colour never gives away a kind). */
export function slotColours(c: Colors): readonly string[] {
  return [c.accent.primary, c.precious.amber, c.ritual.shotDay, c.accent.pigment];
}

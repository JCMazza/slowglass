/**
 * Theme selection (SPEC-029 SG-UI-009, SG-UI-010, SG-UI-013) and the Reduce Motion setting (SG-UI-008).
 * Lamplight follows the OS dark setting unless the person pins a theme in Settings (art bible §4.2).
 * Providers nest: a prop left undefined inherits from the nearest outer provider, so a dev screen can pin a
 * theme while the app shell decides whether the fonts have loaded.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { COLORS, type ColorTokens, type ThemeName } from '../tokens/colors';

export interface Theme {
  readonly name: ThemeName;
  readonly color: ColorTokens;
  /** True once the brand faces are registered; Text uses fallbacks until then. */
  readonly fontsLoaded: boolean;
  readonly reduceMotion: boolean;
}

interface Settings {
  readonly pinned: ThemeName | null;
  readonly fontsLoaded: boolean;
  readonly reduceMotion: boolean | null;
}

const SettingsContext = createContext<Settings | null>(null);

/** Pure selection rule: a pin wins; otherwise dark → lamplight, anything else → daylight. O(1). */
export function selectTheme(pinned: ThemeName | null, scheme: string | null | undefined): ThemeName {
  if (pinned !== null) return pinned;
  return scheme === 'dark' ? 'lamplight' : 'daylight';
}

/** Live OS Reduce Motion setting; false until the first read resolves. */
export function useOsReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (v) => {
        if (live) setReduce(v);
      },
      () => undefined,
    );
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

export interface ThemeProviderProps {
  /** Pin a theme; null follows the OS; undefined inherits from an outer provider (default null). */
  readonly pinned?: ThemeName | null;
  /** Whether the brand fonts are registered; undefined inherits (default false). */
  readonly fontsLoaded?: boolean;
  /** Override the OS Reduce Motion setting (tests and the gallery); undefined inherits or reads the OS. */
  readonly reduceMotion?: boolean;
  readonly children: ReactNode;
}

export function ThemeProvider({ pinned, fontsLoaded, reduceMotion, children }: ThemeProviderProps) {
  const outer = useContext(SettingsContext);
  const settings = useMemo<Settings>(
    () => ({
      pinned: pinned === undefined ? (outer?.pinned ?? null) : pinned,
      fontsLoaded: fontsLoaded ?? outer?.fontsLoaded ?? false,
      reduceMotion: reduceMotion ?? outer?.reduceMotion ?? null,
    }),
    [pinned, fontsLoaded, reduceMotion, outer],
  );
  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

/** The active theme. Works without a provider (daylight, OS motion setting, fallback fonts). */
export function useTheme(): Theme {
  const settings = useContext(SettingsContext);
  const scheme = useColorScheme();
  const osReduce = useOsReduceMotion();
  const name = selectTheme(settings?.pinned ?? null, scheme);
  const fontsLoaded = settings?.fontsLoaded ?? false;
  const reduceMotion = settings?.reduceMotion ?? osReduce;
  return useMemo(
    () => ({ name, color: COLORS[name], fontsLoaded, reduceMotion }),
    [name, fontsLoaded, reduceMotion],
  );
}

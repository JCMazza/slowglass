/**
 * Jest setup for the design system. Skia is a native renderer, so tests swap it for host components that keep
 * the props we assert on (path data, stroke width, colour). Rendering is verified on the emulator.
 */
import type * as ReactModule from 'react';
import type * as RNModule from 'react-native';

jest.mock('@shopify/react-native-skia', () => {
  const { createElement } = jest.requireActual<typeof ReactModule>('react');
  const { View } = jest.requireActual<typeof RNModule>('react-native');
  const host = (name: string) =>
    function SkiaHost(props: Readonly<Record<string, unknown>>) {
      return createElement(View, { testID: `skia-${name}`, ...props });
    };
  return { Canvas: host('canvas'), Group: host('group'), Path: host('path') };
});

// On a cold Jest cache (as in CI) the first render in a suite also pays for transforming React Native's
// Animated and Modal, which took 10-20 s on the dev machine and broke the 5 s default. Real hangs still fail.
jest.setTimeout(30_000);

/**
 * HollisFigure: a stand-in Hollis for the reading and Meet screens (SPEC-031 §6.2). A rounded tortoise with a
 * colourful 13-scute domed shell, drawn with Skia paths. Motion is RN Animated on the native driver: a slow
 * breath (scale under 2%, no bounce) and, for `wave`, a raised foreleg that sways three times and rests.
 * Under Reduce Motion he holds still (SG-ONBOARD-017).
 *
 * INTEGRATOR: when `shared/ui/hollis-3d` lands, swap the body of this component for it and keep the props
 * (`pose`, `size`, `name`), so the onboarding screens need no change.
 */
import { Canvas, Group, Path } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { t } from '../../../shared/i18n/index';
import { EASING, MOTION, useTheme } from '../../../shared/ui/index';
import { BODY, GRID, SCUTES, SHOULDER } from './hollis-geometry';

export type HollisPose = 'idle' | 'wave' | 'happy';

export interface HollisFigureProps {
  readonly pose: HollisPose;
  /** Width in points; height follows the 200 × 160 grid. Default 240. */
  readonly size?: number;
  /** His name, for the accessible label. */
  readonly name: string;
  readonly testID?: string;
}

const OUTLINE = 3;
const BREATH_MS = 2 * MOTION.ritual.durationMs;
const WAVE_MS = MOTION.page.durationMs;
const WAVE_SWAYS = 3;

function useLoop(on: boolean, make: (v: Animated.Value) => Animated.CompositeAnimation): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) {
      v.setValue(0);
      return;
    }
    const anim = make(v);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [on, v, make]);
  return v;
}

function Shape({ d, fill, line }: { readonly d: string; readonly fill: string; readonly line: string }) {
  return (
    <>
      <Path path={d} color={fill} style="fill" />
      <Path path={d} color={line} style="stroke" strokeWidth={OUTLINE} strokeJoin="round" />
    </>
  );
}

/** Rim scutes (8..12) are offset by two, so no scute shares a colour with the one beside or below it. */
const scuteTone = (i: number): number => (i + (i >= 8 ? 2 : 0)) % 5;

type Colors = ReturnType<typeof useTheme>['color'];

/** The still drawing on the 200 × 160 grid: everything but the waving foreleg. */
function Body({ pose, color }: { readonly pose: HollisPose; readonly color: Colors }) {
  const line = color.text.primary;
  const skin = color.accent.pigment;
  const shell = [
    color.accent.primary,
    color.precious.amber,
    color.ritual.shotDay,
    color.emphasis.fig,
    color.trust.brass,
  ];
  const happy = pose === 'happy';
  const stroke = { color: line, style: 'stroke', strokeWidth: OUTLINE, strokeCap: 'round' } as const;
  return (
    <>
      <Shape d={BODY.tail} fill={skin} line={line} />
      <Shape d={BODY.backLeg} fill={skin} line={line} />
      {pose === 'wave' ? null : <Shape d={BODY.frontLeg} fill={skin} line={line} />}
      <Shape d={BODY.neck} fill={skin} line={line} />
      {SCUTES.map((d, i) => (
        <Shape key={d} d={d} fill={shell[scuteTone(i)] ?? skin} line={line} />
      ))}
      <Shape d={BODY.plastron} fill={color.precious.amber} line={line} />
      <Shape d={BODY.head} fill={skin} line={line} />
      <Path path={BODY.cheek} color={color.ritual.shotDay} style="fill" opacity={0.45} />
      {happy ? (
        <Path path={BODY.eyeHappy} {...stroke} />
      ) : (
        <>
          <Path path={BODY.eye} color={line} style="fill" />
          <Path path={BODY.eyeShine} color={color.surface.card} style="fill" />
        </>
      )}
      <Path path={happy ? BODY.smileHappy : BODY.smile} {...stroke} />
    </>
  );
}

const PIVOT = `${(SHOULDER.x / GRID.width) * 100}% ${(SHOULDER.y / GRID.height) * 100}%`;

export function HollisFigure({ pose, size = 240, name, testID }: HollisFigureProps) {
  const { color, reduceMotion } = useTheme();
  const box = useMemo(() => ({ width: size, height: (size * GRID.height) / GRID.width }), [size]);
  const scale = useMemo(() => [{ scale: size / GRID.width }], [size]);
  const breath = useLoop(!reduceMotion, makeBreath);
  const sway = useLoop(!reduceMotion && pose === 'wave', makeWave);
  const breathe = {
    transform: [
      { translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.008] }) },
      { scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] }) },
    ],
  };
  const wave = {
    transformOrigin: PIVOT,
    transform: [{ rotate: sway.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-16deg'] }) }],
  };
  return (
    <View
      style={box}
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t(`hollis.figure.${pose}`, { name })}
    >
      <Animated.View style={[StyleSheet.absoluteFill, breathe]} testID={`${testID ?? 'hollis'}-body`}>
        <Canvas style={box} pointerEvents="none">
          <Group transform={scale}>
            <Body pose={pose} color={color} />
          </Group>
        </Canvas>
        {pose === 'wave' ? (
          <Animated.View style={[StyleSheet.absoluteFill, wave]} testID="hollis-wave-leg">
            <Canvas style={box} pointerEvents="none">
              <Group transform={scale}>
                <Shape d={BODY.waveLeg} fill={color.accent.pigment} line={color.text.primary} />
              </Group>
            </Canvas>
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const [X1, Y1, X2, Y2] = EASING.easeInOut;
const EASE_IN_OUT = Easing.bezier(X1, Y1, X2, Y2);

function makeBreath(v: Animated.Value): Animated.CompositeAnimation {
  const step = (to: number) =>
    Animated.timing(v, { toValue: to, duration: BREATH_MS, easing: EASE_IN_OUT, useNativeDriver: true });
  return Animated.loop(Animated.sequence([step(1), step(0)]));
}

function makeWave(v: Animated.Value): Animated.CompositeAnimation {
  const step = (to: number) =>
    Animated.timing(v, { toValue: to, duration: WAVE_MS, easing: EASE_IN_OUT, useNativeDriver: true });
  return Animated.sequence([
    Animated.loop(Animated.sequence([step(1), step(0)]), { iterations: WAVE_SWAYS }),
    step(0.5),
  ]);
}

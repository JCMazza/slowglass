/**
 * The framework-agnostic Hollis + glasshouse scene kit: plain three.js, no React. The browser preview bundles
 * this file; the native wrapper (hollis-world.tsx) mounts the same objects through @react-three/fiber.
 */
export { FOV_DEG, type Framing } from './camera-rig';
export { buildGlasshouse, type Glasshouse, type GlasshouseOptions } from './glasshouse';
export { buildHollis, type Hollis, type HollisOptions, type HollisParts } from './hollis';
export { createHollisScene, type HollisScene, type HollisSceneOptions } from './hollis-scene';
export { POSES, type Pose } from './pose-machine';
export { TIMES_OF_DAY, timeOfDayForHour, type TimeOfDay } from './time-of-day';

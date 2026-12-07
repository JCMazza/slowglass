/**
 * expo-router route groups (O-owned, frozen after M0). Each group gets its own error boundary
 * (STANDARDS §7); the crisis entry point is rendered by the root layout outside every boundary.
 * The route files live in apps/mobile/app/; src/routes.test.ts keeps the two in sync.
 */
export const ROUTE_GROUPS = [
  '(onboarding)',
  '(home)',
  '(chat)',
  '(notebook)',
  '(rituals)',
  '(errands)',
  '(settings)',
  '(paywall)',
  '(customize)',
  '(dev)',
] as const;
export type RouteGroup = (typeof ROUTE_GROUPS)[number];

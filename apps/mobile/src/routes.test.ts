/**
 * routes.ts is the frozen list of expo-router groups (O-owned). The app/ tree must match it exactly, and
 * every screen in a group must re-export the shared route boundary (STANDARDS §7.2).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROUTE_GROUPS } from './routes';

const APP = join(__dirname, '..', 'app');
const groupsOnDisk = readdirSync(APP, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name.startsWith('('))
  .map((d) => d.name)
  .sort();

test('the app/ route groups are exactly ROUTE_GROUPS', () => {
  expect(groupsOnDisk).toEqual([...ROUTE_GROUPS].sort());
});

test.each(ROUTE_GROUPS)('every screen in %s exports the route ErrorBoundary', (group) => {
  const screens = readdirSync(join(APP, group)).filter((f) => f.endsWith('.tsx') && f !== '_layout.tsx');
  expect(screens.length).toBeGreaterThan(0);
  for (const file of screens) {
    expect(readFileSync(join(APP, group, file), 'utf8')).toMatch(
      /export \{ RouteErrorBoundary as ErrorBoundary \}/,
    );
  }
});

/**
 * Screen-level accessibility check (STANDARDS §16; SPEC-029 SG-UI-014/015): every control on screen has an
 * accessible name and a 44 pt target. Returns how many controls it checked.
 */
import { screen } from '@testing-library/react-native';
import { meetsTarget } from '../../../packages/design-system/src/testing/a11y';

export function expectNamedTargets(): number {
  const controls = [...screen.queryAllByRole('button'), ...screen.queryAllByRole('switch')];
  for (const c of controls) {
    const id = String(c.props['testID']);
    const name: unknown = c.props['accessibilityLabel'];
    expect(typeof name === 'string' && name.length > 0 ? 'named' : `unnamed control ${id}`).toBe('named');
    expect(meetsTarget(c, { fullWidth: true }) ? 'ok' : `small target ${id}`).toBe('ok');
  }
  return controls.length;
}

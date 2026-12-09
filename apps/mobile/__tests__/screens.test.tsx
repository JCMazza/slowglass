/**
 * App shell: crisis line outside every boundary (STANDARDS §7.4), route fallback, dev gallery readout.
 */
import './design-system-mocks';
import { render, screen, userEvent } from '@testing-library/react-native';
import { err } from '@slowglass/core';
import Gallery from '../app/(dev)/gallery';
import Rooms from '../app/(dev)/rooms';
import { CrisisLine, RootErrorBoundary, RouteErrorBoundary } from '../src/shared/ui/index';
import { testDeps, withDeps } from './test-deps';

function Boom(): never {
  throw new Error('boom');
}

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

test('a render crash shows the fogged glass while the crisis line stays on screen', async () => {
  await render(
    <>
      <RootErrorBoundary>
        <Boom />
      </RootErrorBoundary>
      <CrisisLine />
    </>,
  );
  expect(screen.getByText('The glass has fogged.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Need someone now? Call or text 988' })).toBeOnTheScreen();
});

test('the route boundary reports a Defect by name only and offers a retry', async () => {
  const deps = testDeps();
  const retry = jest.fn(async () => undefined);
  await render(<RouteErrorBoundary error={new Error('user text inside')} retry={retry} />, {
    wrapper: withDeps(deps),
  });
  await userEvent.setup().press(screen.getByRole('button', { name: 'Wipe the glass' }));
  expect(retry).toHaveBeenCalled();
  const reported = jest.mocked(deps.logger.error).mock.calls[0]?.[0];
  expect(reported).toMatchObject({ name: 'Defect', message: 'render:Error' });
});

test('the dev gallery shows the SQLCipher version and the registered providers', async () => {
  await render(<Gallery />, { wrapper: withDeps(testDeps()) });
  expect(await screen.findByText('SQLCipher 4.6.1 community · schema v1 · applied 1')).toBeOnTheScreen();
  expect(screen.getByText('relay')).toBeOnTheScreen();
});

test('the dev gallery shows a DB failure by code only', async () => {
  const deps = testDeps({ openDb: async () => err({ kind: 'storage', code: 'CipherUnavailable' }) });
  await render(<Gallery />, { wrapper: withDeps(deps) });
  expect(await screen.findByText('failed: CipherUnavailable')).toBeOnTheScreen();
});

test('the dev rooms list links every room', async () => {
  await render(<Rooms />, { wrapper: withDeps(testDeps()) });
  for (const room of ['Pane', 'Notebook', 'Rituals', 'Errands', 'Settings']) {
    expect(screen.getByText(room)).toBeOnTheScreen();
  }
});

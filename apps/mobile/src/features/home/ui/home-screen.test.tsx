/** Home: greeting by hour, the AI mark by his name, both ways in, and a stage that fails quietly. */
import '../../../../__tests__/design-system-mocks';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';
import { expectNamedTargets } from '../../../../__tests__/a11y';
import { HomeScreen } from './home-screen';

function Boom(): never {
  throw new Error('no GL context');
}

function setup(hour: number, stage = <Text>stage</Text>) {
  const onWrite = jest.fn();
  const onNotebook = jest.fn();
  return {
    onWrite,
    onNotebook,
    view: render(
      <HomeScreen name="Wren" hour={hour} stage={stage} onWrite={onWrite} onNotebook={onNotebook} />,
    ),
  };
}

test('greets by the time of day and names him with the AI mark', async () => {
  await setup(8).view;
  expect(screen.getByText('Morning. The ferns were up before me.')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Wren, an AI companion' })).toBeOnTheScreen();
  expect(screen.getByText('stage')).toBeOnTheScreen();
});

test('opens the Pane and the Notebook', async () => {
  const { onWrite, onNotebook, view } = setup(23);
  await view;
  expect(screen.getByText("Late, isn't it. I'll keep the lamp low.")).toBeOnTheScreen();
  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Write to Wren' }));
  await user.press(screen.getByRole('button', { name: 'Open the notebook' }));
  expect(onWrite).toHaveBeenCalledTimes(1);
  expect(onNotebook).toHaveBeenCalledTimes(1);
  expect(expectNamedTargets()).toBe(2);
});

test('a stage that cannot draw leaves an empty window and a working home', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await setup(14, <Boom />).view;
  expect(screen.getByTestId('home-window-empty')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Write to Wren' })).toBeOnTheScreen();
});

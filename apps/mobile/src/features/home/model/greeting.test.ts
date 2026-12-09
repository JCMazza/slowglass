import { isCopyKey } from '../../../shared/i18n/index';
import { GREETING_KEYS, partOfDay } from './greeting';

test('the greeting follows the local hour, with clean edges', () => {
  expect([4, 5, 11, 12, 16, 17, 21, 22, 0, 23].map(partOfDay)).toEqual([
    'night',
    'morning',
    'morning',
    'afternoon',
    'afternoon',
    'evening',
    'evening',
    'night',
    'night',
    'night',
  ]);
});

test('every part of the day has a greeting in the catalogue', () => {
  Object.values(GREETING_KEYS).forEach((key) => {
    expect(isCopyKey(key)).toBe(true);
  });
});

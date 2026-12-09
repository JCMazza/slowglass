/** Building the model request from the transcript (SPEC-030 SG-CHAT-002, SG-CHAT-004). */
import type { Letter } from '../data/chat-store';
import { buildRequest, toMessages } from './request';

const letter = (role: Letter['role'], body: string): Letter => ({
  uid: body,
  role,
  body,
  createdAt: 0,
  turn: null,
  priority: null,
});

const texts = (letters: readonly Letter[]) =>
  toMessages(letters).map((m) => [m.role, m.parts.map((p) => (p.type === 'text' ? p.text : '')).join('')]);

test('SG-CHAT-004: letters written while away merge into one turn, in written order', () => {
  expect(
    texts([
      letter('user', 'one'),
      letter('user', 'two'),
      letter('assistant', 'reply'),
      letter('user', 'three'),
    ]),
  ).toEqual([
    ['user', 'one\n\ntwo'],
    ['assistant', 'reply'],
    ['user', 'three'],
  ]);
});

test('SG-CHAT-002: a history that starts with a Hollis letter starts with the person instead', () => {
  expect(texts([letter('assistant', 'hello'), letter('user', 'hi')])).toEqual([['user', 'hi']]);
  expect(texts([])).toEqual([]);
});

test('SG-CHAT-002 SG-SAFE-001: a safety turn routes to chat.sensitive with crisis sensitivity; no system text on the device', () => {
  const safety = buildRequest([letter('user', 'x')], { turnId: 't1', safety: true });
  expect(safety.system).toEqual([]);
  expect(safety.meta).toMatchObject({
    route: 'chat.sensitive',
    sensitivity: 'crisis',
    turnId: 't1',
    background: false,
  });
  const everyday = buildRequest([letter('user', 'x')], { turnId: 't2', safety: false });
  expect(everyday.meta).toMatchObject({ route: 'chat.everyday', sensitivity: 'user-content' });
});

test('SG-CHAT-008: the letters being sent come last, after a reply that landed after they were written', () => {
  const waiting: Letter = { ...letter('user', 'second'), turn: 'sending', priority: 'normal' };
  // Written order on disk: first, second (sent while the reply to first was still being written), reply.
  expect(texts([letter('user', 'first'), waiting, letter('assistant', 'reply to first')])).toEqual([
    ['user', 'first'],
    ['assistant', 'reply to first'],
    ['user', 'second'],
  ]);
});

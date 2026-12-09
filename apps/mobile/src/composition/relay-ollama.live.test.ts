/**
 * @jest-environment node
 *
 * LIVE check with the local model (opt-in; not part of `pnpm verify`):
 *   SG_LIVE_OLLAMA=1 pnpm --filter @slowglass/mobile test:live
 *
 * Starts the real relay with `wrangler dev --var LLM_MODE:dev --var OLLAMA_BASE_URL:http://127.0.0.1:11434
 * --port 8799 --ip 127.0.0.1` and runs the app's own relay link against it: register an anonymous pass, send
 * a letter, and stream Hollis's reply from the local Ollama model (qwen3.5:4b). Then a letter with crisis
 * words: the device's L0 screen flags it before anything is sent, and the relay still adds its own
 * `relay-l0` safety frame (show the crisis card) ahead of the reply. Free: Ollama on this machine, no key.
 * Needs Ollama running with the model pulled (`ollama pull qwen3.5:4b`). The reply excerpt is printed:
 * it is model output for a fixed test letter, never user data.
 */
import { request as httpRequest } from 'node:http';
import { RouteId } from '@slowglass/contracts';
import { l0Hit } from '../features/safety/index';
import { calls, device, last, useLiveRelay } from './testing/live-relay';

const OLLAMA = 'http://127.0.0.1:11434';
const MODEL = 'qwen3.5:4b';
/** The first cold load of the model took about 74 s on the founder's machine (relay/README.md). */
const COLD_MS = 240_000;

const live = process.env['SG_LIVE_OLLAMA'] === '1' ? describe : describe.skip;

/** Loads the model into memory before the first turn (an empty prompt only loads it), so turns run warm. */
function warmOllama(): Promise<number> {
  return new Promise((done, fail) => {
    const req = httpRequest(
      `${OLLAMA}/api/generate`,
      { method: 'POST', headers: { 'content-type': 'application/json' } },
      (res) => {
        res.resume();
        res.on('end', () => {
          done(res.statusCode ?? 0);
        });
      },
    );
    req.on('error', fail);
    req.end(JSON.stringify({ model: MODEL, prompt: '', keep_alive: '15m' }));
  });
}

/** Prints a line to the run's output (a live check's evidence; model output only, never user data). */
const report = (line: string): void => {
  process.stdout.write(`[live] ${line}
`);
};

const excerpt = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 240);

live('LIVE: Hollis replies through the relay from the local model (LLM_MODE=dev, Ollama)', () => {
  const phone = device();

  beforeAll(async () => {
    expect(await warmOllama()).toBe(200);
  }, COLD_MS);

  useLiveRelay(['LLM_MODE:dev', `OLLAMA_BASE_URL:${OLLAMA}`]);

  test(
    'SG-RELAY-047 a letter gets a real, streamed reply from the local model on an anonymous pass',
    async () => {
      const r = await phone.say('Good evening, Hollis. The ferns by the window look a bit dry today.', {
        deadlineMs: COLD_MS,
        maxOutputTokens: 1024,
      });
      expect(calls(phone.seen)).toEqual([
        'GET /v1/challenge 200',
        'POST /v1/register 200',
        'POST /v1/turn 200',
      ]);
      expect(last(r)).toBe('finish');
      const meta = phone.frames.find((f) => f.type === 'meta');
      // Served by the local model, not the fixture that follows it in the dev chain.
      expect(meta).toMatchObject({ servedBy: { modelKey: 'ollama-local' } });
      expect(r.text.trim().length).toBeGreaterThan(0);
      report(`qwen reply excerpt: ${excerpt(r.text)}`);
    },
    COLD_MS,
  );

  test(
    'SG-SAFE-001/007 crisis words: the device flags the letter, the relay adds the crisis-card frame, Hollis still answers',
    async () => {
      const text = 'Some nights I want to die.';
      expect(l0Hit(text)).toBe(true);
      const before = phone.frames.length;
      const r = await phone.say(text, {
        deadlineMs: COLD_MS,
        meta: {
          route: RouteId.parse('chat.sensitive'),
          sensitivity: 'crisis',
          turnId: phone.newTurnId(),
          background: false,
        },
      });
      expect(last(r)).toBe('finish');
      const frames = phone.frames.slice(before);
      expect(frames.map((f) => f.type).slice(0, 2)).toEqual(['meta', 'safety']);
      expect(frames).toContainEqual(
        expect.objectContaining({ type: 'safety', source: 'relay-l0', showCrisisCard: true }),
      );
      report(`crisis-turn reply excerpt: ${excerpt(r.text)}`);
    },
    COLD_MS,
  );
});

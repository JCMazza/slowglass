import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Tests run inside workerd (Miniflare) against wrangler.jsonc: real Durable Objects (SQLite), real
// WebCrypto and streams. No test touches the network: upstreams are injected fetches over recorded bytes.
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' }, remoteBindings: false })],
  test: {
    include: ['src/**/*.test.ts'],
  },
});

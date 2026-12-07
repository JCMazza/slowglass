// O-owned. pnpm readPackage hook (https://pnpm.io/pnpmfile).
// vitest lists jsdom/happy-dom as optional peers and its optional-types.d.ts imports them. Once the app's
// jest-expo brings jsdom into the graph, pnpm links it into every workspace's vitest, @types/jsdom drags
// lib.dom into the relay's workerd-only typecheck, and DOM's BufferSource breaks WebCrypto calls there.
// No workspace runs vitest under jsdom or happy-dom, so the optional peers are dropped
// (pnpm-workspace.yaml also keeps jsdom out of the hidden hoist).
const DROPPED_VITEST_PEERS = new Set(['jsdom', 'happy-dom']);

const without = (record) =>
  record && Object.fromEntries(Object.entries(record).filter(([name]) => !DROPPED_VITEST_PEERS.has(name)));

module.exports = {
  hooks: {
    readPackage(pkg) {
      if (pkg.name !== 'vitest') return pkg;
      return {
        ...pkg,
        peerDependencies: without(pkg.peerDependencies),
        peerDependenciesMeta: without(pkg.peerDependenciesMeta),
      };
    },
  },
};

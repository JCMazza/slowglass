/**
 * `pnpm ship [--merge]`: the one road to main without GitHub Pro rulesets (docs/engineering/MERGE-GUARD.md).
 *   1. Refuses on main, on a dirty tree, or with commits missing the attribution trailer.
 *   2. Runs `pnpm verify` locally.
 *   3. Pushes the slice branch (never forced) and opens its PR if none exists.
 *   4. Waits for every CI check on the PR; any failure stops here.
 *   5. With --merge only: merges with a merge commit, pinned to the verified head SHA, and deletes the branch.
 * The merge guard hook blocks the same commands when an agent types them directly.
 * @complexity time O(commits on the branch) plus CI wall time; space O(1)
 */
import { execFileSync, spawnSync } from 'node:child_process';

const TRAILER = 'Co-Authored-By: Claude';
const PROTECTED = new Set(['main', 'master']);

function out(cmd: string, args: readonly string[]): string {
  return execFileSync(cmd, args, { encoding: 'utf8' }).trim();
}

/** Runs a command with inherited stdio; returns its exit status (127 if it could not start). */
function run(cmd: string, args: readonly string[]): number {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  return r.status ?? 127;
}

function fail(msg: string): never {
  console.error(`ship: ${msg}`);
  process.exit(1);
}

function preflight(): string {
  const branch = out('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (PROTECTED.has(branch)) fail('you are on main. Branch first: ws/<id>-<slice>.');
  if (out('git', ['status', '--porcelain']) !== '')
    fail('the working tree is not clean. Commit or stash first.');
  run('git', ['fetch', '--quiet', 'origin', 'main']);
  const bodies = out('git', ['log', '--format=%H%x1f%B%x1e', 'origin/main..HEAD']).split('\x1e');
  const missing = bodies
    .map((b) => b.trim())
    .filter((b) => b !== '' && !b.includes(TRAILER))
    .map((b) => b.slice(0, 12));
  if (missing.length > 0) fail(`commits without the attribution trailer: ${missing.join(', ')}`);
  return branch;
}

const sleep = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

/** CI registers its checks a few seconds after the push; `gh pr checks` fails until it has. */
function waitForChecks(branch: string): void {
  for (let i = 0; i < 18; i += 1) {
    const r = spawnSync('gh', ['pr', 'checks', branch, '--json', 'name', '--jq', 'length'], {
      encoding: 'utf8',
    });
    if (Number(r.stdout.trim()) > 0) return;
    sleep(10_000);
  }
  fail('no CI checks appeared on the PR within 3 minutes.');
}

function main(): void {
  const merge = process.argv.includes('--merge');
  const branch = preflight();
  if (run('pnpm', ['verify']) !== 0) fail('`pnpm verify` failed; nothing was pushed.');
  if (run('git', ['push', '-u', 'origin', branch]) !== 0) fail('push failed.');
  if (run('gh', ['pr', 'view', branch, '--json', 'number']) !== 0) {
    if (run('gh', ['pr', 'create', '--fill', '--head', branch, '--base', 'main']) !== 0)
      fail('could not open the PR.');
  }
  const head = out('git', ['rev-parse', 'HEAD']);
  waitForChecks(branch);
  if (run('gh', ['pr', 'checks', branch, '--watch', '--fail-fast']) !== 0)
    fail('CI is not green on the PR. Fix it and run `pnpm ship` again.');
  if (!merge) {
    console.log(`ship: ${branch} is verified and green. Run \`pnpm ship --merge\` to merge it.`);
    return;
  }
  const args = ['pr', 'merge', branch, '--merge', '--delete-branch', '--match-head-commit', head];
  if (run('gh', args) !== 0) fail('merge failed (did the branch move after CI ran?).');
  console.log(`ship: merged ${branch} at ${head.slice(0, 12)}.`);
}

main();

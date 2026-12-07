/**
 * Claude Code merge guard (06 §9 "Merge policy without Pro"; docs/engineering/MERGE-GUARD.md).
 * A PreToolUse hook on the Bash tool. It denies the git and gh commands that would put unverified work
 * on `main`: pushing to main, force pushes, `--no-verify`, merging a PR outside `pnpm ship`, and
 * committing or merging while `main` is checked out. `pnpm ship` itself runs `pnpm verify`, waits for
 * CI and only then merges, so it is the one road to main.
 *
 * Runs with plain Node 24 (type stripping): `node --no-warnings scripts/merge-guard.ts`, reading the hook
 * JSON on stdin. It imports only Node built-ins so it works before `pnpm install`. Exit 0 always; a
 * denial is the JSON decision on stdout. This is a guard rail for agents, not a security boundary.
 * @complexity time O(command length) space O(command length)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PROTECTED = new Set(['main', 'master']);
const FORCE_FLAGS = new Set(['-f', '--force', '--force-with-lease', '--force-if-includes', '--mirror']);
const SHIP_HINT = 'Use `pnpm ship` (verify, push the branch, wait for CI) or `pnpm ship --merge`.';

export interface Verdict {
  readonly deny: boolean;
  readonly reason: string;
}

const ALLOW: Verdict = { deny: false, reason: '' };
const deny = (reason: string): Verdict => ({ deny: true, reason: `merge-guard: ${reason}` });

/** Splits a shell line into simple commands on `;`, `&&`, `||`, `|` and newlines. */
export function segments(command: string): string[][] {
  return command
    .split(/\|\||&&|[;|\n]/u)
    .map((s) =>
      s
        .trim()
        .split(/\s+/u)
        .filter((t) => t.length > 0)
        .map((t) => t.replace(/^['"]|['"]$/gu, '')),
    )
    .filter((s) => s.length > 0);
}

/** Drops leading `VAR=value` assignments and git's global options (`-C dir`, `-c k=v`, `--no-pager`). */
function gitArgs(tokens: readonly string[]): string[] | null {
  let i = 0;
  while (i < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/u.test(tokens[i] ?? '')) i += 1;
  if (tokens[i] !== 'git') return null;
  i += 1;
  while (i < tokens.length && (tokens[i] ?? '').startsWith('-')) {
    i += tokens[i] === '-C' || tokens[i] === '-c' ? 2 : 1;
  }
  return tokens.slice(i);
}

function refTargetsProtected(refspec: string): boolean {
  const dst = refspec.includes(':') ? refspec.slice(refspec.indexOf(':') + 1) : refspec;
  const name = dst.replace(/^\+/u, '').replace(/^refs\/heads\//u, '');
  return PROTECTED.has(name);
}

function checkPush(args: readonly string[], branch: string): Verdict {
  const flags = args.filter((a) => a.startsWith('-'));
  const positional = args.filter((a) => !a.startsWith('-'));
  if (flags.some((f) => FORCE_FLAGS.has(f) || f.startsWith('--force-with-lease=')))
    return deny(`force pushes are blocked. ${SHIP_HINT}`);
  if (flags.includes('--no-verify')) return deny('`--no-verify` skips the pre-push `pnpm verify` hook.');
  if (flags.includes('--all') || flags.includes('--delete') || flags.includes('-d'))
    return deny('`--all` and `--delete` pushes are blocked; push one slice branch at a time.');
  const refspecs = positional.slice(1); // positional[0] is the remote
  if (refspecs.some((r) => r.startsWith('+'))) return deny(`force refspecs (+ref) are blocked. ${SHIP_HINT}`);
  if (refspecs.some(refTargetsProtected)) return deny(`pushing to main is blocked. ${SHIP_HINT}`);
  const pushesCurrent = refspecs.length === 0 || refspecs.includes('HEAD');
  if (pushesCurrent && PROTECTED.has(branch)) return deny(`main is checked out. ${SHIP_HINT}`);
  return ALLOW;
}

function checkGit(args: readonly string[], branch: string): Verdict {
  const [sub, ...rest] = args;
  switch (sub) {
    case 'push':
      return checkPush(rest, branch);
    case 'commit':
      if (rest.includes('--no-verify') || rest.includes('-n'))
        return deny('`--no-verify` skips the pre-commit checks.');
      return PROTECTED.has(branch) ? deny('do not commit on main; branch first (ws/<id>-<slice>).') : ALLOW;
    case 'merge':
    case 'rebase':
    case 'cherry-pick':
    case 'am':
      return PROTECTED.has(branch) ? deny(`\`git ${sub}\` on main is blocked. ${SHIP_HINT}`) : ALLOW;
    case undefined:
    default:
      return ALLOW;
  }
}

function checkGh(tokens: readonly string[]): Verdict {
  if (tokens[0] !== 'gh') return ALLOW;
  if (tokens[1] === 'pr' && tokens[2] === 'merge')
    return deny(`merging outside the guard is blocked. ${SHIP_HINT}`);
  if (
    tokens[1] === 'api' &&
    tokens.some((t) => /\/pulls\/\d+\/merge\b|\/merges\b|\/git\/refs\/heads\/(main|master)\b/u.test(t))
  )
    return deny(`merging or moving main through the API is blocked. ${SHIP_HINT}`);
  return ALLOW;
}

/** Pure decision for one Bash command line, given the checked-out branch. */
export function classify(command: string, branch: string): Verdict {
  for (const tokens of segments(command)) {
    const git = gitArgs(tokens);
    const v = git === null ? checkGh(tokens) : checkGit(git, branch);
    if (v.deny) return v;
  }
  return ALLOW;
}

interface HookInput {
  readonly cwd: string;
  readonly command: string;
}

function parseInput(raw: string): HookInput | null {
  const data: unknown = JSON.parse(raw);
  if (typeof data !== 'object' || data === null) return null;
  const cwd = 'cwd' in data && typeof data.cwd === 'string' ? data.cwd : process.cwd();
  const input = 'tool_input' in data ? data.tool_input : null;
  if (typeof input !== 'object' || input === null || !('command' in input)) return null;
  return typeof input.command === 'string' ? { cwd, command: input.command } : null;
}

function currentBranch(cwd: string): string {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
  } catch {
    return ''; // not a repo: branch-dependent rules do not apply
  }
}

function main(): void {
  let input: HookInput | null = null;
  try {
    input = parseInput(readFileSync(0, 'utf8'));
  } catch {
    input = null; // malformed hook input: make no decision rather than block every command
  }
  if (input === null || !/\b(git|gh)\b/u.test(input.command)) return;
  const v = classify(input.command, currentBranch(input.cwd));
  if (!v.deny) return;
  const out = {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: v.reason,
    },
  };
  process.stdout.write(`${JSON.stringify(out)}\n`);
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('scripts/merge-guard.ts')) main();

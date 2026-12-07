/** Tests for the Claude Code merge guard. Run with `pnpm test:scripts` (node:test via tsx). */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { classify, segments } from './merge-guard';

const denied = (cmd: string, branch = 'ws/m0-scaffold'): boolean => classify(cmd, branch).deny;

void describe('merge guard', () => {
  void test('allows ordinary branch work', () => {
    for (const cmd of [
      'git status',
      'git push -u origin ws/m0-scaffold',
      'git push origin HEAD',
      'git push',
      'git commit -m "x"',
      'git merge main',
      'gh pr create --fill',
      'gh pr checks --watch',
      'pnpm ship',
      'cd /c/repo && git log --oneline -5',
    ])
      assert.equal(denied(cmd), false, cmd);
  });

  void test('blocks pushes that land on main', () => {
    for (const cmd of [
      'git push origin main',
      'git push origin HEAD:main',
      'git push origin ws/x:refs/heads/main',
      'git -C /c/repo push origin master',
      'cd /c/repo && git push origin main',
    ])
      assert.equal(denied(cmd), true, cmd);
    assert.equal(denied('git push', 'main'), true);
    assert.equal(denied('git push origin HEAD', 'main'), true);
  });

  void test('blocks force pushes, --no-verify and bulk pushes on any branch', () => {
    for (const cmd of [
      'git push --force',
      'git push -f origin ws/x',
      'git push --force-with-lease origin ws/x',
      'git push --force-with-lease=ws/x origin ws/x',
      'git push origin +ws/x',
      'git push --no-verify',
      'git push --all',
      'git push origin --delete ws/x',
      'git commit --no-verify -m x',
      'GIT_TRACE=1 git push --force',
    ])
      assert.equal(denied(cmd), true, cmd);
  });

  void test('blocks merging outside pnpm ship', () => {
    assert.equal(denied('gh pr merge 12 --squash'), true);
    assert.equal(denied('gh api -X PUT repos/o/r/pulls/12/merge'), true);
    assert.equal(denied('gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=abc'), true);
    assert.equal(denied('git merge ws/x', 'main'), true);
    assert.equal(denied('git commit -m x', 'main'), true);
  });

  void test('segments split compound commands', () => {
    assert.deepEqual(segments('a b && c; d | e || f'), [['a', 'b'], ['c'], ['d'], ['e'], ['f']]);
  });
});

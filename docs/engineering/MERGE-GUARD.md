# Merge guard: keeping `main` green without GitHub Pro

Status: **proposed** (M0, 2026-12-07). Owner: O. Decision record: ADR-0001 (ownership and frozen interfaces) and 06 §9 ("Merge policy without Pro").

## Why

The repo is private on GitHub Free. Rulesets, branch protection and required status checks need GitHub Pro on private repos, and Pro is a paid plan (C9 free-first). So nothing on GitHub's side stops a push to `main` or a merge with red CI. Agents do almost all of the pushing and merging, so the guard sits where agents act: in Claude Code and in git hooks. A post-push audit on GitHub catches anything that slips past.

## The four layers

| Layer | Where | What it does | Can be bypassed by |
|---|---|---|---|
| 1. Claude Code hook | `scripts/merge-guard.ts`, a `PreToolUse` hook on `Bash` | Denies `git push` to `main`/`master`, force pushes (`-f`, `--force*`, `+ref`, `--mirror`), `--no-verify`, `--all`/`--delete` pushes, `gh pr merge`, `gh api` calls that merge or move `main`, and commit/merge/rebase/cherry-pick while `main` is checked out. The denial reason tells the agent to use `pnpm ship`. | A person at the terminal; an agent that writes its own script (a guard rail, not a security boundary) |
| 2. `pnpm ship [--merge]` | `scripts/ship.ts` | Refuses on `main`, on a dirty tree or with commits missing the attribution trailer; runs `pnpm verify`; pushes the slice branch (never forced); opens the PR; waits for every CI check; with `--merge`, merges with a merge commit pinned to the verified head SHA (`--match-head-commit`) and deletes the branch. | Nothing in the normal flow; it is the road |
| 3. lefthook | `lefthook.yml` | pre-commit: Prettier, ESLint, generated files current. pre-push: the full `pnpm verify`. | `--no-verify` (blocked by layer 1 for agents) |
| 4. Post-push audit | `.github/workflows/post-push-audit.yml` | When `ci` fails on a push to `main`, opens an issue and a revert PR for that commit. | Nothing; it runs on GitHub |

`ci.yml` itself runs on every PR and every push to `main` (see the header of that file for the job list).

## Turning the hook on (founder or O, one time)

Agents may not edit Claude Code settings, so the hook is not active until a person adds it. Add this to the project's `.claude/settings.json` (merge it with the existing `permissions` and `enabledPlugins` keys):

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node --no-warnings \"$CLAUDE_PROJECT_DIR/scripts/merge-guard.ts\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

- The script needs only Node 24 (it runs TypeScript by type stripping and imports only Node built-ins), so it works before `pnpm install` and on Windows.
- Exit code is always 0. A denial is a JSON `permissionDecision: "deny"` on stdout; anything else means "no decision", so the normal permission flow applies.
- Malformed hook input makes no decision rather than blocking every command.
- Check it by asking an agent to run `git push --force`; it should be refused with a reason that names `pnpm ship`.

## Day-to-day

```sh
git switch -c ws/w2-s1-db          # one branch per slice
# … commits, each ending with the attribution trailer …
pnpm ship                          # verify, push, open PR, wait for CI
pnpm ship --merge                  # O only: the same, then merge when green
```

## Repo settings that help (free, founder's hands)

- Settings → General → Pull Requests: allow merge commits; enable "Automatically delete head branches".
- Settings → Actions → General → Workflow permissions: read-only by default (every job here asks for what it needs), and tick "Allow GitHub Actions to create and approve pull requests" so the audit can open its revert PR. Without it the audit still opens the issue.
- Do not add a `GITLEAKS_LICENSE` or any other secret: CI installs gitleaks, osv-scanner, actionlint and pinact as checksum-pinned binaries and needs no tokens beyond `GITHUB_TOKEN`.

## Known gaps

- The hook reads the command text. Aliases, shell functions and scripts that call git are not inspected.
- CI cannot block a merge on GitHub Free; it can only report and audit. The audit closes the loop after the fact.
- lefthook's hooks live in the shared `.git/hooks` of the main checkout, so every worktree uses them (see the M0 Stage 1 report about the Git LFS `pre-push.old`).

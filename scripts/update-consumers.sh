#!/usr/bin/env bash
# Refresh jstack's skills in every repo that installs them, and push each change to that repo's main.
#
# Usage: JSTACK_CONSUMERS="owner/repo owner/repo" GH_TOKEN=<token with push access> scripts/update-consumers.sh
#   DRY_RUN=1 prints what would change and pushes nothing.
#
# Only skills from julsgud/jstack move; skills from other sources stay at their pinned commit.
# Only .agents/skills/ and skills-lock.json are committed: a repo's own .claude/skills/ stays as it is.
# Repo names are masked in GitHub Actions logs, since this repo's logs are public.
set -euo pipefail

: "${JSTACK_CONSUMERS:?set JSTACK_CONSUMERS to the repos, space-separated}"
: "${GH_TOKEN:?set GH_TOKEN to a token that can push to them}"
if [ -n "${GITHUB_ACTIONS:-}" ]; then
  for repo in $JSTACK_CONSUMERS; do echo "::add-mask::$repo"; done
fi
sha=$(git ls-remote https://github.com/julsgud/jstack.git refs/heads/main | cut -c1-7)
n=0
failed=0
for repo in $JSTACK_CONSUMERS; do
  n=$((n + 1))
  dir=$(mktemp -d)
  if ! (
    set -euo pipefail
    git clone -q --depth 20 "https://x-access-token:${GH_TOKEN}@github.com/${repo}.git" "$dir"
    cd "$dir"
    bunx --bun skills update --source julsgud/jstack -p -y > update.log 2>&1 || { tail -5 update.log; exit 1; }
    rm -f update.log
    git checkout -q -- .claude 2>/dev/null || true
    git clean -fdq -- .claude 2>/dev/null || true
    git add -A -- .agents/skills skills-lock.json
    if git diff --cached --quiet; then echo "repo $n: up to date"; exit 0; fi
    if [ -n "${DRY_RUN:-}" ]; then echo "repo $n: would update"; git diff --cached --name-only; exit 0; fi
    git -c user.name="Julio Gudino" -c user.email="12491708+julsgud@users.noreply.github.com" \
      commit -q -m "chore(skills): update jstack to $sha"
    git push -q origin HEAD:main || { git pull -q --rebase origin main && git push -q origin HEAD:main; }
    echo "repo $n: updated to $sha"
  ); then
    echo "repo $n: failed"
    failed=1
  fi
  rm -rf "$dir"
done
exit "$failed"

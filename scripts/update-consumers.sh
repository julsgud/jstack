#!/usr/bin/env bash
# Refresh jstack's skills in every repo that installs them, and push each change to that repo's main.
#
# Usage: JSTACK_CONSUMERS="owner/repo owner/repo" GH_TOKEN=<token with push access> scripts/update-consumers.sh
#   DRY_RUN=1 prints what would change and pushes nothing.
#   JSTACK_ADD="<skill> <skill>" also adds those jstack skills to every repo that lacks them.
#
# Only skills from julsgud/jstack move; skills from other sources stay at their pinned commit.
# A skill new to jstack since the repo's last update is added to it.
# Only .agents/skills/, skills-lock.json and a new skill's .claude/skills/ link are committed: a
# repo's own .claude/skills/ stays as it is.
# Each commit's body lists the jstack commits it brings, so the repo's own history says what changed.
# Repo names are masked in GitHub Actions logs, since this repo's logs are public.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
git -C "$root" fetch -q origin main 2>/dev/null || true

# jstack skills a repo has never seen: on main, missing from its lock as it was before this update,
# and added after every commit that lock pins. A skill that existed when the repo last updated and is missing was left out on purpose.
new_skills() {
  local lock=$1 name added pin seen
  for name in $(git -C "$root" ls-tree --name-only origin/main skills/ | sed 's#^skills/##'); do
    git -C "$root" cat-file -e "origin/main:skills/$name/SKILL.md" 2>/dev/null || continue
    jq -e --arg n "$name" '.skills[$n]' "$lock" > /dev/null && continue
    added=$(git -C "$root" log --diff-filter=A --format=%H origin/main -- "skills/$name/SKILL.md" | tail -1)
    seen=""
    for pin in $(jq -r '[.skills[] | select(.source == "julsgud/jstack") | .commit] | unique | .[]' "$lock"); do
      if git -C "$root" merge-base --is-ancestor "$added" "$pin" 2>/dev/null; then seen=1; break; fi
    done
    [ -z "$seen" ] && echo "$name"
  done
  return 0
}

# The jstack commits that touched each skill whose hash changed between two lock files, oldest first.
changes() {
  local old=$1 new=$2 name from to skilldir hashes=""
  for name in $(jq -r --slurpfile o "$old" '.skills | to_entries[]
      | select(.value.source == "julsgud/jstack" and .value.computedHash != ($o[0].skills[.key].computedHash // "")) | .key' "$new"); do
    to=$(jq -r --arg n "$name" '.skills[$n].commit' "$new")
    from=$(jq -r --arg n "$name" '.skills[$n].commit // empty' "$old")
    skilldir=$(dirname "$(jq -r --arg n "$name" '.skills[$n].skillPath' "$new")")
    if [ -z "$from" ]; then echo "- new skill: $name"; continue; fi
    hashes="$hashes $(git -C "$root" log --format=%H "$from..$to" -- "$skilldir" 2>/dev/null | tr '\n' ' ')"
  done
  # shellcheck disable=SC2086
  [ -n "${hashes// /}" ] && git -C "$root" log --no-walk=sorted --reverse --format='- %s (%h)' $hashes
  return 0
}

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
    git clone -q --depth 20 "https://x-access-token:${GH_TOKEN}@github.com/${repo}.git" "$dir/repo"
    cd "$dir/repo"
    git show HEAD:skills-lock.json > "$dir/lock.old" 2>/dev/null || echo '{"skills":{}}' > "$dir/lock.old"
    bunx --bun skills update --source julsgud/jstack -p -y > update.log 2>&1 || { tail -5 update.log; exit 1; }
    rm -f update.log
    new=$( { new_skills "$dir/lock.old"; for name in ${JSTACK_ADD:-}; do
      jq -e --arg n "$name" '.skills[$n]' skills-lock.json > /dev/null || echo "$name"; done; } | sort -u | tr '\n' ' ')
    if [ -n "${new// /}" ]; then
      # shellcheck disable=SC2086
      bunx --bun skills add julsgud/jstack --skill $new --agent codex claude-code -y > add.log 2>&1 || { tail -5 add.log; exit 1; }
      rm -f add.log
    fi
    git checkout -q -- .claude 2>/dev/null || true
    git clean -fdq -- .claude 2>/dev/null || true
    # A new skill gets its .claude/skills link, as the repo's other jstack skills have; a repo's own
    # skill of the same name keeps its place.
    for name in $new; do
      if [ -d .claude/skills ] && [ ! -e ".claude/skills/$name" ]; then
        ln -s "../../.agents/skills/$name" ".claude/skills/$name"
        git add -- ".claude/skills/$name"
      fi
    done
    git add -A -- .agents/skills skills-lock.json
    if git diff --cached --quiet; then echo "repo $n: up to date"; exit 0; fi
    { printf 'chore(skills): update jstack to %s\n\n' "$sha"; changes "$dir/lock.old" skills-lock.json; } > "$dir/msg"
    if [ -n "${DRY_RUN:-}" ]; then echo "repo $n: would update"; git diff --cached --name-only; sed 's/^/  | /' "$dir/msg"; exit 0; fi
    git -c user.name="Julio Gudino" -c user.email="12491708+julsgud@users.noreply.github.com" \
      commit -q -F "$dir/msg"
    git push -q origin HEAD:main || { git pull -q --rebase origin main && git push -q origin HEAD:main; }
    echo "repo $n: updated to $sha"
  ); then
    echo "repo $n: failed"
    failed=1
  fi
  rm -rf "$dir"
done
exit "$failed"

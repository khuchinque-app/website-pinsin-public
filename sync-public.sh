#!/usr/bin/env bash
#
# sync-public.sh - keep the public sanitized snapshot in sync with the private repo.
#
#   sync-public.sh to-public    regenerate + push the public snapshot from private
#   sync-public.sh to-private   copy public changes into the private repo and commit
#
# Model:
#   private = source of truth (all files, including internal docs/notes)
#   public  = sanitized subset (INCLUDE list only, VPS IP scrubbed in 2 files)
#
# to-public:  git archive private HEAD (tracked files only, so .env / notes are
#             never included) into the public worktree, re-apply the IP scrubs,
#             commit, push. Run this AFTER committing your private work.
# to-private: fetch the public repo, copy every public-tracked file into the
#             private worktree (PROTECTED files are skipped so the scrubbed
#             public versions never clobber the real private values), commit.
#
# Requirements: git. to-public additionally needs a GitHub token in
#   ~/.config/pinsin-gh-token (chmod 600) or $PINSIN_GH_TOKEN.
#
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PRIVATE=$SCRIPT_DIR
PUBLIC=$PRIVATE/../website-pinsin-public
TOKEN_FILE=${PINSIN_GH_TOKEN:-$HOME/.config/pinsin-gh-token}
DEFAULT_PUBLIC_URL=https://github.com/khuchinque-app/website-pinsin-public.git
PUBLIC_URL=${PINSIN_PUBLIC_URL:-$DEFAULT_PUBLIC_URL}

# Sanitized file set: only these tracked paths may appear in the public repo.
INCLUDE='
apps
frontends
asset
scripts
tests
.github
AGENTS.md
CLAUDE.md
README.md
LICENSE
.gitignore
.npmrc
eslint.config.ts
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
turbo.json
sync-public.sh
'

# Files the public copy holds with the VPS IP scrubbed. Never copy these
# public -> private, or the real values in the private repo get clobbered.
PROTECTED='apps/backend/medusa-config.ts
tests/browser-login-test.mjs'

die() { echo "ERROR: $*" >&2; exit 1; }

git_public() { # git_public <git args...> -- auth against the public repo with the token
  [ -f "$TOKEN_FILE" ] || die "GitHub token not found at $TOKEN_FILE (see header of this script)"
  local askpass
  askpass=$(mktemp)
  printf '#!/bin/sh\ncat "%s"\n' "$TOKEN_FILE" > "$askpass"
  chmod +x "$askpass"
  trap 'rm -f "$askpass"' EXIT
  GIT_TERMINAL_PROMPT=0 GIT_ASKPASS="$askpass" git -c credential.helper= "$@" "$PUBLIC_URL"
}

scrubs() { # re-apply the two IP scrubs in the public worktree
  sed -i 's|http://177\.202\.255\.90:9000|http://your-domain:9000|g' "$PUBLIC/apps/backend/medusa-config.ts"
  sed -i 's|http://177\.202\.255\.90:9000|http://localhost:9000|g' "$PUBLIC/tests/browser-login-test.mjs"
}

ensure_public_repo() {
  [ -d "$PUBLIC/.git" ] || git clone --quiet "$PUBLIC_URL" "$PUBLIC"
  ensure_git_identity "$PUBLIC"
}

ensure_git_identity() { # repo-local identity fallback so sync commits never fail
  git -C "$1" config user.name >/dev/null 2>&1 || git -C "$1" config user.name khuchinque-app
  git -C "$1" config user.email >/dev/null 2>&1 || git -C "$1" config user.email khuchinque-app@users.noreply.github.com
}

cmd_to_public() {
  # untracked files never reach the public snapshot (git archive HEAD is tracked-only),
  # so only block on modified/deleted tracked files
  local mod
  mod=$(git -C "$PRIVATE" status --porcelain | grep -v '^??' || true)
  [ -z "$mod" ] || die "private repo has modified tracked files - commit them first:
$mod"
  ensure_public_repo
  [ -z "$(git -C "$PUBLIC" status --porcelain)" ] \
    || die "public worktree has uncommitted changes - clean it first (git -C $PUBLIC checkout -- .)"
  # wipe public-tracked content, re-extract the sanitized set from private HEAD
  git -C "$PUBLIC" rm -rq . 2>/dev/null || true
  (cd "$PRIVATE" && git archive HEAD $INCLUDE) | tar -x -C "$PUBLIC"
  scrubs
  git -C "$PUBLIC" add -A
  if git -C "$PUBLIC" diff --cached --quiet; then
    echo "public snapshot already up to date - nothing to push"
  else
    git -C "$PUBLIC" commit -q -m "Sync: public snapshot from private $(git -C "$PRIVATE" rev-parse --short HEAD)"
    git_public push -q origin main
    echo "pushed public snapshot (private $(git -C "$PRIVATE" rev-parse --short HEAD) -> public $(git -C "$PUBLIC" rev-parse --short HEAD))"
  fi
}

cmd_to_private() {
  ensure_public_repo
  git -C "$PUBLIC" pull --ff-only origin main --quiet
  local protected f
  protected=$(mktemp)
  printf '%s\n' "$PROTECTED" > "$protected"
  while IFS= read -r f; do
    if grep -qxF "$f" "$protected"; then
      echo "  skip (protected): $f"
      continue
    fi
    mkdir -p "$PRIVATE/$(dirname "$f")"
    cp -f "$PUBLIC/$f" "$PRIVATE/$f"
  done < <(git -C "$PUBLIC" ls-files)
  rm -f "$protected"
  git -C "$PRIVATE" add -A
  if git -C "$PRIVATE" diff --cached --quiet; then
    echo "private repo already matches public snapshot - nothing to commit"
  else
    git -C "$PRIVATE" commit -q -m "Sync: pull public snapshot $(git -C "$PUBLIC" rev-parse --short HEAD) into private"
    echo "committed public changes into private (push the private repo separately if you want it on GitHub)"
  fi
}

case ${1:-} in
  to-public)  cmd_to_public ;;
  to-private) cmd_to_private ;;
  *)
    echo "usage: $(basename "$0") {to-public|to-private}"
    exit 2
    ;;
esac

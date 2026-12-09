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
# Requirements: git, python3. to-public additionally needs a GitHub token in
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
  # The URL is appended LAST, so call with remote-less args: git_public push -q
  [ -f "$TOKEN_FILE" ] || die "GitHub token not found at $TOKEN_FILE (see header of this script)"
  ASKPASS_FILE=$(mktemp)
  printf '#!/bin/sh\ncat "%s"\n' "$TOKEN_FILE" > "$ASKPASS_FILE"
  chmod +x "$ASKPASS_FILE"
  trap 'rm -f "${ASKPASS_FILE:-}"' EXIT
  GIT_TERMINAL_PROMPT=0 GIT_ASKPASS="$ASKPASS_FILE" git -c credential.helper= "$@" "$PUBLIC_URL"
  rm -f "$ASKPASS_FILE"
  ASKPASS_FILE=
  trap - EXIT
}

# Open directory $2 relative to dir_fd $1 (retrying through dentry-cache flapping).
# Prints the new fd on success, returns 4 on failure.
openat_retry() {
  local parent=$1 name=$2 i out=""
  for i in $(seq 1 60); do
    out=$(python3 -c "import os,sys
fd=int(sys.argv[1]); name=sys.argv[2]
try:
    print(os.open(name, os.O_RDONLY | os.O_DIRECTORY, dir_fd=fd))
except OSError:
    pass" "$parent" "$name")
    [ -n "$out" ] && { echo "$out"; return 0; }
    sleep 0.5
  done
  return 4
}

# Walk $1 (an absolute path under /home) from /home down through openat +
# /proc/self/fd links, so it does not depend on a reliable dentry cache for the
# full path. Leaves the shell's CWD at the target.
cd_into() {
  local target=$1
  if cd -- "$target" 2>/dev/null; then return 0; fi
  local fd i part
  fd=$(openat_retry / home) || die "cannot open /home (dentry cache flapping)"
  cd -- "/proc/self/fd/$fd" || die "cannot use /proc/self/fd/$fd"
  target=${target#/home}
  target=${target#/}
  while [ -n "$target" ]; do
    part=${target%%/*}
    case $target in */*) target=${target#"$part"/} ;; *) target= ;; esac
    fd=$(openat_retry "$fd" "$part") || die "cannot open '$part' on the way to $1"
    cd -- "/proc/self/fd/$fd" || die "cannot use /proc/self/fd/$fd for '$part'"
  done
  return 0
}

ensure_public_repo() {
  [ -d .git ] || { cd_into "$PUBLIC"; git clone --quiet "$PUBLIC_URL" .; }
  ensure_git_identity
}

ensure_git_identity() { # repo-local identity fallback so sync commits never fail
  git config user.name >/dev/null 2>&1 || git config user.name khuchinque-app
  git config user.email >/dev/null 2>&1 || git config user.email khuchinque-app@users.noreply.github.com
}

scrubs() { # re-apply the two IP scrubs (run with CWD = public worktree)
  sed -i 's|http://177\.202\.255\.90:9000|http://your-domain:9000|g' apps/backend/medusa-config.ts
  sed -i 's|http://177\.202\.255\.90:9000|http://localhost:9000|g' tests/browser-login-test.mjs
}

cmd_to_public() {
  # untracked files never reach the public snapshot (git archive HEAD is tracked-only),
  # so only block on modified/deleted tracked files
  local mod
  cd_into "$PRIVATE"
  mod=$(git status --porcelain | grep -v '^??' || true)
  [ -z "$mod" ] || die "private repo has modified tracked files - commit them first:
$mod"
  cd_into "$PUBLIC"
  ensure_public_repo
  [ -z "$(git status --porcelain)" ] \
    || die "public worktree has uncommitted changes - clean it first (cd into it and: git checkout -- . && git clean -fd)"
  # wipe public-tracked content, re-extract the sanitized set from private HEAD
  git rm -rq . 2>/dev/null || true
  (cd_into "$PRIVATE" && git archive HEAD $INCLUDE) | tar -x -C .
  scrubs
  git add -A
  if git diff --cached --quiet; then
    echo "public snapshot already up to date - nothing to push"
  else
    git commit -q -m "Sync: public snapshot from private $(cd_into "$PRIVATE"; git rev-parse --short HEAD)"
    [ "$(git symbolic-ref --short HEAD)" = main ] || die "public repo is not on branch main - refusing to push"
    git_public push -q
    echo "pushed public snapshot (private $(cd_into "$PRIVATE"; git rev-parse --short HEAD) -> public $(git rev-parse --short HEAD))"
  fi
}

cmd_to_private() {
  cd_into "$PUBLIC"
  ensure_public_repo
  git pull --ff-only origin main --quiet
  local protected f
  protected=$(mktemp)
  printf '%s\n' "$PROTECTED" > "$protected"
  while IFS= read -r f; do
    if grep -qxF "$f" "$protected"; then
      echo "  skip (protected): $f"
      continue
    fi
    mkdir -p "../$(dirname "$f")"
    cp -f "$f" "../$f"
  done < <(git ls-files)
  rm -f "$protected"
  cd_into "$PRIVATE"
  git add -A
  if git diff --cached --quiet; then
    echo "private repo already matches public snapshot - nothing to commit"
  else
    git commit -q -m "Sync: pull public snapshot $(cd_into "$PUBLIC"; git rev-parse --short HEAD) into private"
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

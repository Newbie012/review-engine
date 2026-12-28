#!/usr/bin/env bash
set -euo pipefail

find_private() {
  while read -r name; do
    if [ "$(GH_TOKEN="$TOKEN" gh api "repos/$OWNER/$name" --jq .private)" = true ]; then
      echo "$name"
    fi
  done
}

list_names() {
  git -C "$1" submodule foreach --quiet --recursive "git remote get-url origin" |
    sed -nE "s#^(https://github\.com/|(ssh://)?git@github\.com[:/])$OWNER/([^/]+)\$#\3#Ip" |
    sed 's/\.git$//' | sort -u
}

names=""
[ -z "${TOKEN:-}" ] || names="$(list_names "$1" | find_private | paste -sd , -)"
echo "private-submodules=$names"

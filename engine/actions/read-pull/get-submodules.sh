#!/usr/bin/env bash
set -euo pipefail

export GIT_TERMINAL_PROMPT=0
export GIT_CONFIG_COUNT=2
export GIT_CONFIG_KEY_0="url.https://github.com/.insteadOf" GIT_CONFIG_VALUE_0="git@github.com:"
export GIT_CONFIG_KEY_1="url.https://github.com/.insteadOf" GIT_CONFIG_VALUE_1="ssh://git@github.com/"

if [ -n "${TOKEN:-}" ]; then
  credentials="$(printf 'x-access-token:%s' "$TOKEN" | base64 | tr -d '\n')"
  echo "::add-mask::$credentials"
  export GIT_CONFIG_COUNT=3
  export GIT_CONFIG_KEY_2="http.https://github.com/.extraHeader"
  export GIT_CONFIG_VALUE_2="Authorization: Basic $credentials"
fi

git -C "$1" submodule update --init --recursive --depth 1 ||
  echo "::warning::Some submodules of $1 are missing."

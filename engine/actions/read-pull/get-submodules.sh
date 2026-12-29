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

get_submodules() {
  local folder="$1" mode name
  while IFS=" " read -r -d "" mode name; do
    [ "$mode" = 160000 ] || continue
    git -C "$folder" submodule update --init --depth 1 -- "$name" </dev/null ||
      echo "::warning::A submodule of $repository is missing."
    [ ! -e "$folder/$name/.git" ] || get_submodules "$folder/$name"
  done < <(git -C "$folder" ls-files -z --format="%(objectmode) %(path)")
}

repository="$1"
get_submodules "$repository"

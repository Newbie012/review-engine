#!/bin/sh
cd "$HOME/claude" || exit 1
call=1
[ -e args-1 ] && call=2
printf '%s\n' "$@" > "args-$call"
cat "$HOME/home/context/tests.json" > "tests-$call" 2> /dev/null
cat "answer-$call"

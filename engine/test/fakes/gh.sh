#!/bin/sh
has_input=
for arg; do
  shift
  set -- "$@" --form-string "arg=$arg"
  [ "$arg" = "--input" ] && has_input=1
done
[ -n "$has_input" ] && exec curl --silent --fail-with-body "$@" --form "input=<-" "$GH_SERVER"
exec curl --silent --fail-with-body "$@" "$GH_SERVER"

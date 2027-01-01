#!/usr/bin/env bash
set -euo pipefail

driver=cc
if [[ "$0" == *++ ]]; then
  driver=c++
fi
if [[ $# -eq 1 && ( "$1" == --version || "$1" == '-?' ) ]]; then
  exec zig "$driver" -target x86_64-linux-gnu "$1"
fi

args=()
while (( $# )); do
  case "$1" in
    --target|-target)
      shift
      target=${1:?Missing compiler target}
      ;;
    --target=*|-target=*)
      target=${1#*=}
      ;;
    *)
      args+=("$1")
      shift
      continue
      ;;
  esac
  case "$target" in
    x86_64-unknown-linux-gnu|x86_64-linux-gnu) ;;
    *) echo "Unexpected Linux compiler target: $target" >&2; exit 1 ;;
  esac
  shift
done
exec zig "$driver" -target x86_64-linux-gnu.2.17 "${args[@]}"

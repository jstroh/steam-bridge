#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "$(zig version)" != 0.14.1 ]]; then
  echo "Linux releases require Zig 0.14.1" >&2
  exit 1
fi

toolchain=$(mktemp -d)
trap 'rm -rf "$toolchain"' EXIT
install -m 755 scripts/linux-clang.sh "$toolchain/clang"
ln -s clang "$toolchain/clang++"
export CC_x86_64_unknown_linux_gnu="$toolchain/clang"
export CXX_x86_64_unknown_linux_gnu="$toolchain/clang++"
export CARGO_ENCODED_RUSTFLAGS="-Clinker=$toolchain/clang"
cargo build --locked --release --target x86_64-unknown-linux-gnu -p steam-bridge-native
library="${CARGO_TARGET_DIR:-target}/x86_64-unknown-linux-gnu/release/libsteam_bridge_native.so"
addon=packages/steam-bridge/steam_bridge_native.linux-x64-gnu.node
cp "$library" "$addon"
cmp "$library" "$addon"

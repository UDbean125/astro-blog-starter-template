#!/usr/bin/env bash
# Patch Astro middleware vite-plugin to use double quotes for import paths.
# Prevents build failures when project directory contains apostrophes.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="$SCRIPT_DIR/node_modules/astro/dist/core/middleware/vite-plugin.js"

if [ ! -f "$TARGET" ]; then
  echo "[patch] Astro middleware vite-plugin not found — skipping."
  exit 0
fi

if grep -q "from '\${resolvedMiddlewareId}'" "$TARGET" 2>/dev/null; then
  sed -i.bak "s/from '\${resolvedMiddlewareId}'/from \"\${resolvedMiddlewareId}\"/g" "$TARGET"
  sed -i.bak "s/from '\${normalizePath(entrypoint)}'/from \"\${normalizePath(entrypoint)}\"/g" "$TARGET"
  rm -f "${TARGET}.bak"
  echo "[patch] Fixed apostrophe-in-path issue in Astro middleware plugin."
else
  echo "[patch] Already patched or format changed — skipping."
fi

#!/bin/sh
set -eu
cd "$(dirname "$0")"
export HUMANOIT_CLAY_GLB="${HUMANOIT_CLAY_GLB:-$HOME/Downloads/clay heads 3d model set 1 - 4k.glb}"
export HUMANOIT_V15_GLB="${HUMANOIT_V15_GLB:-$PWD/../../keystonecapers/art/claymation-trial/female-v15-face-v1/humanoit/v15.glb}"
# This checkout reads the runtime path before Vite loads its environment.
if [ -z "${HUMANOIT_HOME:-}" ]; then
  preview=${HUMANOIT_PREVIEW_HOME:-}
  if [ -z "$preview" ] && [ -f .env.local ]; then
    preview=$(awk '/^HUMANOIT_PREVIEW_HOME=/{sub(/^HUMANOIT_PREVIEW_HOME=/, ""); print; exit}' .env.local)
  fi
  if [ -n "$preview" ]; then export HUMANOIT_HOME="$preview"; fi
fi
exec node_modules/.bin/vite --mode web --host 127.0.0.1 --port "${HUMANOIT_CLAY_PORT:-5856}"

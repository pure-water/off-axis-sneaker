#!/usr/bin/env bash
# Replaces the link files in public/models with the real .glb models they point to.
set -euo pipefail
cd "$(dirname "$0")"

status=0
for name in shoe face; do
  file="public/models/${name}.glb"
  if [ "$(head -c 4 "$file" | tr -d '\0')" = "glTF" ]; then
    echo "$file: already a model"
    continue
  fi

  # Download next to the link and swap only once it is a real model, so a failure keeps the link
  if curl -fL "$(cat "$file")" -o "$file.download" && [ "$(head -c 4 "$file.download" | tr -d '\0')" = "glTF" ]; then
    mv "$file.download" "$file"
    echo "$file: downloaded"
  else
    rm -f "$file.download"
    echo "$file: download failed, link kept" >&2
    status=1
  fi
done
exit $status

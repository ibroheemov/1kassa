#!/usr/bin/env bash
# Installed on the server as /opt/apps/1kassa/deploy.sh by server-setup.sh.
#
#   deploy.sh <commit-sha>          deploy that image
#
# GitHub Actions reaches it through an SSH key that can run nothing else: the sha arrives as the SSH command and a
# short-lived registry token on stdin. Without a token the image must already be on the server.
set -euo pipefail

IMAGE=ghcr.io/ibroheemov/1kassa
cd /opt/apps/1kassa

tag="${1:-${SSH_ORIGINAL_COMMAND:-}}"
[[ "$tag" =~ ^[0-9a-f]{40}$ ]] || { echo "usage: deploy.sh <40-character commit sha>" >&2; exit 2; }

exec 9>.deploy.lock
flock -n 9 || { echo "another deploy is running" >&2; exit 1; }

token=""
[[ -t 0 ]] || read -r -t 10 token || true
if [[ -n "$token" ]]; then
  # A throwaway Docker config, so the token is not left on the server.
  config="$(mktemp -d)"
  trap 'rm -rf "$config"' EXIT
  printf '%s' "$token" | docker --config "$config" login ghcr.io -u github-actions --password-stdin >/dev/null
  docker --config "$config" pull --quiet "$IMAGE:$tag"
fi
docker image inspect "$IMAGE:$tag" >/dev/null

previous="$(cat .current-tag 2>/dev/null || true)"

start() {
  docker run --rm "$IMAGE:$1" cat deploy/compose.yaml > compose.yaml
  IMAGE_TAG="$1" docker compose up -d --remove-orphans --wait --wait-timeout 240
}

if [[ -n "$previous" ]]; then
  ./backup.sh pre-deploy
fi

if ! start "$tag"; then
  echo "Deploy of $tag failed" >&2
  docker logs --tail 80 1kassa >&2 || true
  if [[ -n "$previous" && "$previous" != "$tag" ]]; then
    echo "Going back to $previous (database migrations are not undone)" >&2
    start "$previous"
  fi
  exit 1
fi

echo "$tag" > .current-tag
echo "IMAGE_TAG=$tag" > .image.env

# Keep the running and the previous image; the disk is small. Only this app's images are touched.
docker images "$IMAGE" --format '{{.Tag}}' | grep -vx -e "$tag" -e "${previous:-$tag}" |
  while read -r old; do docker rmi "$IMAGE:$old" >/dev/null || true; done
echo "Deployed $tag"

#!/usr/bin/env bash
# Gives GitHub Actions a way to deploy. Run once from your computer (needs ssh access and a signed-in gh):
#
#   deploy/setup-github.sh root@<server> <server-address>
#
# It makes a new SSH key that can only run /opt/apps/1kassa/deploy.sh, adds it to the server, stores it in the
# repository's "production" environment secrets and deletes the local copy.
set -euo pipefail
host="${1:?usage: deploy/setup-github.sh user@server server-address}"
address="${2:?usage: deploy/setup-github.sh user@server server-address}"
repo=ibroheemov/1kassa

dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
ssh-keygen -q -t ed25519 -N '' -C 1kassa-github-deploy -f "$dir/key"

# Replaces any earlier deploy key of this app.
printf 'command="/opt/apps/1kassa/deploy.sh",restrict %s\n' "$(cat "$dir/key.pub")" |
  ssh "$host" 'set -e; umask 077; mkdir -p ~/.ssh; touch ~/.ssh/authorized_keys
    line="$(cat)"
    { grep -v " 1kassa-github-deploy$" ~/.ssh/authorized_keys || true; echo "$line"; } > ~/.ssh/authorized_keys.new
    mv ~/.ssh/authorized_keys.new ~/.ssh/authorized_keys'

# The server's host key, read over the connection you already trust.
ssh "$host" 'cat /etc/ssh/ssh_host_ed25519_key.pub' | awk -v a="$address" '{print a, $1, $2}' > "$dir/known_hosts"

# Only runs from main may read these secrets.
gh api -X PUT "repos/$repo/environments/production" \
  -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true' >/dev/null
gh api -X POST "repos/$repo/environments/production/deployment-branch-policies" -f name=main >/dev/null 2>&1 || true

gh secret set SSH_PRIVATE_KEY -R "$repo" --env production < "$dir/key"
gh secret set SSH_KNOWN_HOSTS -R "$repo" --env production < "$dir/known_hosts"
printf '%s' "$address" | gh secret set SSH_HOST -R "$repo" --env production
printf '%s' "${host%@*}" | gh secret set SSH_USER -R "$repo" --env production
echo "GitHub Actions can now deploy."

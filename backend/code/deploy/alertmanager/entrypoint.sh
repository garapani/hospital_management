#!/bin/sh
# Renders the Alertmanager config with the ops webhook URL from the environment, then starts
# Alertmanager. The rendered config lives in /tmp (container-local, mode 0600) because it contains
# the webhook URL; the committed template has only a placeholder.
set -eu

: "${ALERTMANAGER_WEBHOOK_URL:?Error: ALERTMANAGER_WEBHOOK_URL environment variable is required}"

template=/etc/alertmanager/alertmanager.yml.tmpl
config=/tmp/alertmanager.yml

# Escape the characters sed treats specially in the replacement text (backslash, &, |).
escaped_url="$(printf '%s' "$ALERTMANAGER_WEBHOOK_URL" | sed 's/[\\&|]/\\&/g')"
umask 077
sed "s|__OPS_WEBHOOK_URL__|${escaped_url}|g" "$template" > "$config"

exec /bin/alertmanager \
  --config.file="$config" \
  --storage.path=/alertmanager \
  --web.listen-address=0.0.0.0:9093

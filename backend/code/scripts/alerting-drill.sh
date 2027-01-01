#!/usr/bin/env bash
# Firing/resolution drill for the 7.9 alert rules (deploy/prometheus/rules/vaidya.yml).
#
# Fully isolated: own compose project ("vaidya-alert-drill"), own scratch Postgres, own containers,
# own named volume, localhost-only high ports. It never touches the shared dev containers (Postgres/
# Redis/MinIO) or the shared database. It loads the REAL rule file, blackbox config, Alertmanager
# entrypoint/config template, backup scripts, and backup image-independent heartbeat helper.
#
# Flow:
#   1. Start the drill stack (Prometheus, Alertmanager, blackbox/node exporters, target, receiver,
#      scratch Postgres).
#   2. Run scripts/backup-db.sh for real: success run -> heartbeat success=1; failed run against a
#      nonexistent DB -> heartbeat success=0 while last_success is preserved.
#   3. Backdate last_success in the heartbeat textfile by 30h to simulate a stale backup (documented
#      in the drill output) and drive the drill target into failing API/readiness/database/outbox
#      state.
#   4. Wait until the local webhook receiver has firing notifications for every expected alert.
#   5. Resolve: run a real successful backup and restore the target to healthy; wait for resolved
#      notifications for every expected alert.
#
# Not live-drilled here because of their longer `for` windows (covered by promtool unit tests in
# deploy/prometheus/tests/vaidya.test.yml): VaidyaApiMetricsScrapeDown, VaidyaOutboxCollectionFailing,
# VaidyaBackupHeartbeatMissing, VaidyaBackupMetricsUnavailable.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_CODE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DRILL_COMPOSE="$REPO_CODE_DIR/deploy/alerting/drill/docker-compose.yml"
DRILL_PROJECT="${DRILL_PROJECT:-vaidya-alert-drill}"

export DRILL_PROMETHEUS_PORT="${DRILL_PROMETHEUS_PORT:-19090}"
export DRILL_ALERTMANAGER_PORT="${DRILL_ALERTMANAGER_PORT:-19093}"
export DRILL_WEBHOOK_PORT="${DRILL_WEBHOOK_PORT:-19095}"
export DRILL_TARGET_PORT="${DRILL_TARGET_PORT:-18080}"
PROM_URL="http://127.0.0.1:${DRILL_PROMETHEUS_PORT}"
AM_URL="http://127.0.0.1:${DRILL_ALERTMANAGER_PORT}"
WEBHOOK_URL="http://127.0.0.1:${DRILL_WEBHOOK_PORT}"
TARGET_URL="http://127.0.0.1:${DRILL_TARGET_PORT}"

DRILL_DIR="$(mktemp -d "${TMPDIR:-/tmp}/vaidya-alert-drill.XXXXXX")"
export DRILL_DIR
BACKUP_METRICS_DIR="$DRILL_DIR/backups"
mkdir -p "$BACKUP_METRICS_DIR"
chmod 0755 "$DRILL_DIR" "$BACKUP_METRICS_DIR"

EXPECTED_ALERTS=(
  VaidyaApiLivenessFailing
  VaidyaApiReadinessFailing
  VaidyaDatabaseUnavailable
  VaidyaOutboxPendingBacklog
  VaidyaOutboxAttemptBacklog
  VaidyaOutboxFailed
  VaidyaBackupFailed
  VaidyaBackupStale
)

log() { printf '==> %s\n' "$*"; }

cleanup() {
  local rc=$?
  if [ "$rc" -ne 0 ]; then
    echo "Drill FAILED (exit $rc) - recent drill container logs:" >&2
    docker compose -f "$DRILL_COMPOSE" -p "$DRILL_PROJECT" logs --tail=80 >&2 || true
  fi
  docker compose -f "$DRILL_COMPOSE" -p "$DRILL_PROJECT" down -v --remove-orphans >/dev/null 2>&1 || true
  rm -f "${BACKUP_METRICS_DIR}"/hospital_db_*.dump.gz \
    "${BACKUP_METRICS_DIR}"/vaidya_backup.prom \
    "${BACKUP_METRICS_DIR}"/.vaidya_backup.prom.* 2>/dev/null || true
  rmdir "$BACKUP_METRICS_DIR" "$DRILL_DIR" 2>/dev/null || true
}
trap cleanup EXIT

wait_for_url() {
  local url="$1" label="$2" attempts="${3:-90}" i
  for ((i = 1; i <= attempts; i++)); do
    if curl -fsS "$url" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "Timed out waiting for $label ($url)" >&2
  return 1
}

wait_for_targets() {
  local deadline=$(( $(date -u +%s) + 120 ))
  while [ "$(date -u +%s)" -lt "$deadline" ]; do
    if curl -fsS --get "$PROM_URL/api/v1/query" \
      --data-urlencode 'query=up{job=~"vaidya-api|vaidya-api-probes|vaidya-backup"}' |
      python3 -c 'import json,sys; r=json.load(sys.stdin)["data"]["result"]; sys.exit(0 if len(r) >= 4 and all(x["value"][1] == "1" for x in r) else 1)' 2>/dev/null; then
      return 0
    fi
    sleep 2
  done
  echo "Timed out waiting for Prometheus targets to be UP" >&2
  curl -fsS --get "$PROM_URL/api/v1/query" \
    --data-urlencode 'query=up{job=~"vaidya-api|vaidya-api-probes|vaidya-backup"}' >&2 || true
  return 1
}

query_prom() {
  curl -fsS --get "$PROM_URL/api/v1/query" --data-urlencode "query=$1" |
    python3 -c 'import json,sys; r=json.load(sys.stdin)["data"]["result"]; print(r[0]["value"][1] if r else "")'
}

wait_for_query_value() {
  local query="$1" expected="$2" timeout_s="${3:-60}" deadline value
  deadline=$(( $(date -u +%s) + timeout_s ))
  value=""
  while [ "$(date -u +%s)" -lt "$deadline" ]; do
    value="$(query_prom "$query" 2>/dev/null || true)"
    if [ "$value" = "$expected" ]; then
      return 0
    fi
    sleep 2
  done
  echo "Timed out waiting for Prometheus $query == $expected (last: ${value:-none})" >&2
  return 1
}

control() {
  curl -fsS -X POST -H 'Content-Type: application/json' -d "$1" "$TARGET_URL/control" >/dev/null
}

# Prints any expected alert names that do not yet have a webhook notification with $1 status.
# Exits non-zero if any are missing.
missing_alerts() {
  local mode="$1"
  shift
  python3 - "$WEBHOOK_URL" "$mode" "$@" <<'PY'
import json, sys, urllib.request
url, mode, expected = sys.argv[1], sys.argv[2], set(sys.argv[3:])
try:
    with urllib.request.urlopen(url + '/events', timeout=5) as response:
        events = json.load(response)
except Exception as exc:
    print('webhook-unreachable=' + str(exc))
    sys.exit(1)
seen = set()
for event in events:
    for alert in event.get('payload', {}).get('alerts', []):
        if alert.get('status') == mode:
            seen.add(alert.get('labels', {}).get('alertname'))
missing = sorted(expected - seen)
print('missing-' + mode + '=' + ','.join(missing))
sys.exit(1 if missing else 0)
PY
}

wait_for_alerts() {
  local mode="$1" timeout_s="$2"
  shift 2
  local deadline
  deadline=$(( $(date -u +%s) + timeout_s ))
  while [ "$(date -u +%s)" -lt "$deadline" ]; do
    if missing_alerts "$mode" "$@" >/dev/null 2>&1; then
      log "Webhook received '$mode' notifications for: $*"
      return 0
    fi
    sleep 5
  done
  echo "Timed out waiting for '$mode' notifications for: $*" >&2
  missing_alerts "$mode" "$@" >&2 || true
  return 1
}

run_backup() {
  local database="$1"
  BACKUP_DIR="$BACKUP_METRICS_DIR" \
    BACKUP_METRICS_DIR="$BACKUP_METRICS_DIR" \
    COMPOSE_FILE="$DRILL_COMPOSE" \
    POSTGRES_SERVICE=postgres \
    POSTGRES_USER=hospital_db_user \
    POSTGRES_DB="$database" \
    bash "$SCRIPT_DIR/backup-db.sh"
}

heartbeat_value() {
  awk -v key="$1" '$1 == key { print $2; exit }' "$BACKUP_METRICS_DIR/vaidya_backup.prom"
}

backdate_last_success() {
  local old_ts="$1" file="$BACKUP_METRICS_DIR/vaidya_backup.prom" tmp
  tmp="$(mktemp "$BACKUP_METRICS_DIR/.vaidya_backup.prom.XXXXXX")"
  awk -v ts="$old_ts" \
    '$1 == "vaidya_backup_last_success_timestamp_seconds" { print $1, ts; next } { print }' \
    "$file" > "$tmp"
  chmod 0644 "$tmp"
  mv -f "$tmp" "$file"
}

log "Starting isolated drill stack '$DRILL_PROJECT' (scratch dir $DRILL_DIR)"
docker compose -f "$DRILL_COMPOSE" -p "$DRILL_PROJECT" up -d
wait_for_url "$PROM_URL/-/ready" "Prometheus"
wait_for_url "$AM_URL/-/ready" "Alertmanager"
wait_for_url "$WEBHOOK_URL/health" "drill webhook receiver"
wait_for_url "$TARGET_URL/state" "drill target"
wait_for_targets
log "Prometheus, Alertmanager, webhook receiver, and all scraped targets are up"

log "Running the real scripts/backup-db.sh against the scratch Postgres (success)"
run_backup hospital_db >/dev/null
[ "$(heartbeat_value vaidya_backup_last_run_success)" = "1" ]
first_success="$(heartbeat_value vaidya_backup_last_success_timestamp_seconds)"
[ "$first_success" -gt 0 ]
wait_for_query_value 'vaidya_backup_last_run_success' '1' 60
log "Success heartbeat observed by Prometheus (last_success_timestamp_seconds=$first_success)"

log "Running scripts/backup-db.sh against a nonexistent database (expected failure)"
if run_backup missing_db >/dev/null 2>&1; then
  echo "Expected the backup against missing_db to fail, but it returned 0" >&2
  exit 1
fi
[ "$(heartbeat_value vaidya_backup_last_run_success)" = "0" ]
[ "$(heartbeat_value vaidya_backup_last_success_timestamp_seconds)" = "$first_success" ]
wait_for_query_value 'vaidya_backup_last_run_success' '0' 60
log "Failure heartbeat observed by Prometheus; last_success preserved ($first_success)"

stale_ts=$(( $(date -u +%s) - 30 * 3600 ))
backdate_last_success "$stale_ts"
log "Backdated vaidya_backup_last_success_timestamp_seconds to $stale_ts (30h ago) to simulate a stale backup"

log "Driving API liveness, readiness, database, and outbox signals into failing state"
control '{"liveness":false,"readiness":false,"database_up":0,"outbox_pending":150,"outbox_retrying":3,"outbox_failed":2,"outbox_oldest_pending_age_seconds":3600}'

log "Waiting for firing notifications for ${#EXPECTED_ALERTS[@]} alerts (up to 5m)"
wait_for_alerts firing 300 "${EXPECTED_ALERTS[@]}"

log "Resolving: real successful backup + healthy target state"
run_backup hospital_db >/dev/null
control '{"liveness":true,"readiness":true,"database_up":1,"outbox_pending":0,"outbox_retrying":0,"outbox_failed":0,"outbox_oldest_pending_age_seconds":0}'
wait_for_alerts resolved 180 "${EXPECTED_ALERTS[@]}"

log "Webhook notification history:"
python3 - "$WEBHOOK_URL" <<'PY'
import json, sys, urllib.request
with urllib.request.urlopen(sys.argv[1] + '/events', timeout=5) as response:
    events = json.load(response)
for event in events:
    for alert in event.get('payload', {}).get('alerts', []):
        labels = alert.get('labels', {})
        print(f"  {event['receivedAt']}  {alert.get('status', ''):8}  {labels.get('alertname', '')}  severity={labels.get('severity', '')}")
PY

log "Drill PASSED: all ${#EXPECTED_ALERTS[@]} expected alerts fired and resolved through Alertmanager to the webhook receiver"

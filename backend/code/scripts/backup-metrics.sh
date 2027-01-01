#!/usr/bin/env bash
# Shared heartbeat/metrics writer for the two backup paths: scripts/backup-db.sh (host cron) and
# scripts/backup-cron-entrypoint.sh (the `backup` service in docker-compose.prod.yml). The
# `backup` container image copies this file next to its entrypoint (deploy/backup/Dockerfile).
#
# Writes "$BACKUP_METRICS_DIR/vaidya_backup.prom" (defaults to $BACKUP_DIR) in Prometheus textfile
# format. The prod `node-exporter` service mounts the shared backups directory read-only as its
# textfile collector directory, so Prometheus scrapes these metrics without another exporter.
# Written atomically and 0644 because node_exporter runs as `nobody` and must be able to read it.
# The previous file is read only to preserve last_success across a failed run.

backup_metrics_file() {
  local metrics_dir="${BACKUP_METRICS_DIR:-${BACKUP_DIR:-./backups}}"
  printf '%s/vaidya_backup.prom' "$metrics_dir"
}

backup_metrics_previous_success() {
  local file="$1" value
  value=''
  if [ -f "$file" ]; then
    value="$(awk '$1 == "vaidya_backup_last_success_timestamp_seconds" { print $2; exit }' "$file" 2>/dev/null || true)"
  fi
  case "$value" in
    ''|*[!0-9]*) printf '0' ;;
    *) printf '%s' "$value" ;;
  esac
}

backup_metrics_write() {
  local success="$1" started_epoch="$2"
  local file dir now duration previous tmp
  now="$(date -u +%s)"
  duration="$(awk -v start="$started_epoch" -v end="$now" 'BEGIN { seconds = end - start; if (seconds < 0) seconds = 0; printf "%.3f", seconds }')"
  file="$(backup_metrics_file)"
  dir="$(dirname "$file")"
  mkdir -p "$dir"
  if [ "$success" = "1" ]; then
    previous="$now"
  else
    previous="$(backup_metrics_previous_success "$file")"
  fi
  tmp="$(mktemp "$dir/.vaidya_backup.prom.XXXXXX")"
  cat > "$tmp" <<EOF
# HELP vaidya_backup_last_run_timestamp_seconds Unix timestamp (seconds) of the most recent backup run attempt.
# TYPE vaidya_backup_last_run_timestamp_seconds gauge
vaidya_backup_last_run_timestamp_seconds $now
# HELP vaidya_backup_last_success_timestamp_seconds Unix timestamp (seconds) of the most recent successful backup, or 0 if none has succeeded.
# TYPE vaidya_backup_last_success_timestamp_seconds gauge
vaidya_backup_last_success_timestamp_seconds $previous
# HELP vaidya_backup_last_run_success Whether the most recent backup run succeeded (1) or failed (0).
# TYPE vaidya_backup_last_run_success gauge
vaidya_backup_last_run_success $success
# HELP vaidya_backup_last_run_duration_seconds Duration of the most recent backup run in seconds.
# TYPE vaidya_backup_last_run_duration_seconds gauge
vaidya_backup_last_run_duration_seconds $duration
EOF
  # mktemp creates 0600; the node_exporter container reads as `nobody`, so make it world-readable.
  chmod 0644 "$tmp"
  mv -f "$tmp" "$file"
}

backup_metrics_record_success() {
  backup_metrics_write 1 "$1"
}

backup_metrics_record_failure() {
  backup_metrics_write 0 "$1"
}

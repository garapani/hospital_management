#!/usr/bin/env python3
"""Drill-only stand-in for the API's /api/metrics and /api/health{,/ready} endpoints.

It emits the exact metric names the real API's OperationalMetricsService registers, with state
controllable through POST /control so scripts/alerting-drill.sh can make alerts fire and resolve
without touching the shared dev stack. This file is drill tooling, not deployed to production.
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

STATE = {
    "liveness": True,
    "readiness": True,
    "database_up": 1,
    "outbox_pending": 0,
    "outbox_retrying": 0,
    "outbox_failed": 0,
    "outbox_oldest_pending_age_seconds": 0,
    "outbox_collection_up": 1,
    "scrape_down": False,
}

BOOL_KEYS = {"liveness", "readiness", "scrape_down"}
INT_KEYS = {
    "database_up",
    "outbox_pending",
    "outbox_retrying",
    "outbox_failed",
    "outbox_oldest_pending_age_seconds",
    "outbox_collection_up",
}


def metrics_text(state):
    gauges = [
        ("vaidya_database_up", "1 when the public-schema database answered SELECT 1 on the last check, 0 otherwise.", state["database_up"]),
        ("vaidya_outbox_pending_events", "Outbox events in Pending status summed across active tenant schemas.", state["outbox_pending"]),
        ("vaidya_outbox_retrying_events", "Pending outbox events with at least one failed attempt.", state["outbox_retrying"]),
        ("vaidya_outbox_failed_events", "Outbox events in Failed status (attempts exhausted).", state["outbox_failed"]),
        ("vaidya_outbox_oldest_pending_age_seconds", "Age in seconds of the oldest Pending outbox event.", state["outbox_oldest_pending_age_seconds"]),
        ("vaidya_outbox_collection_up", "1 when the last outbox metrics collection pass succeeded.", state["outbox_collection_up"]),
    ]
    lines = []
    for name, help_text, value in gauges:
        lines.append(f"# HELP {name} {help_text}")
        lines.append(f"# TYPE {name} gauge")
        lines.append(f"{name} {value}")
    return "\n".join(lines) + "\n"


class Handler(BaseHTTPRequestHandler):
    # The real NestJS/Express API answers HTTP/1.1, and deploy/blackbox/blackbox.yml only accepts
    # HTTP/1.1+ responses; BaseHTTPRequestHandler defaults to HTTP/1.0, which would keep the probe
    # failing even when the drill target is healthy.
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        return

    def _send(self, status, body, content_type="application/json"):
        payload = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == "/api/health":
            status = 200 if STATE["liveness"] else 503
            self._send(status, json.dumps({"status": "ok" if status == 200 else "error"}))
        elif self.path == "/api/health/ready":
            status = 200 if STATE["readiness"] else 503
            self._send(status, json.dumps({"status": "ok" if status == 200 else "error", "database": "up" if status == 200 else "down"}))
        elif self.path == "/api/metrics":
            if STATE["scrape_down"]:
                self._send(503, "metrics unavailable\n", "text/plain; version=0.0.4; charset=utf-8")
            else:
                self._send(200, metrics_text(STATE), "text/plain; version=0.0.4; charset=utf-8")
        elif self.path == "/state":
            self._send(200, json.dumps(STATE))
        else:
            self._send(404, json.dumps({"error": "not found"}))

    def do_POST(self):
        if self.path != "/control":
            self._send(404, json.dumps({"error": "not found"}))
            return
        length = int(self.headers.get("Content-Length", "0"))
        try:
            update = json.loads(self.rfile.read(length) or b"{}")
        except json.JSONDecodeError:
            self._send(400, json.dumps({"error": "invalid json"}))
            return
        for key, value in update.items():
            if key not in STATE:
                self._send(400, json.dumps({"error": f"unknown key {key}"}))
                return
            if key in BOOL_KEYS:
                STATE[key] = bool(value)
            elif key in INT_KEYS:
                STATE[key] = int(value)
        self._send(200, json.dumps(STATE))


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()

#!/usr/bin/env python3
"""Local Alertmanager webhook receiver for the 7.9 alerting drill (drill tooling only).

POST /webhook stores each Alertmanager webhook payload; GET /events returns everything received
so scripts/alerting-drill.sh can assert firing and resolved notifications were delivered.
"""
import json
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

EVENTS = []
LOCK = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def _send(self, status, body):
        payload = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == "/health":
            self._send(200, {"status": "ok"})
        elif self.path == "/events":
            with LOCK:
                events = list(EVENTS)
            self._send(200, events)
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/webhook":
            self._send(404, {"error": "not found"})
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw or b"{}")
        except json.JSONDecodeError:
            self._send(400, {"error": "invalid json"})
            return
        with LOCK:
            EVENTS.append(
                {
                    "receivedAt": datetime.now(timezone.utc).isoformat(),
                    "payload": payload,
                }
            )
        self._send(200, {"received": 1})


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 5000), Handler).serve_forever()

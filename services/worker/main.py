import json
import os
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler
from urllib.parse import urljoin


class handler(BaseHTTPRequestHandler):
    """Vercel Python runtime entrypoint for internal worker triggers via API_URL service binding."""

    def _write_json(self, code: int, payload: dict[str, object]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        self._write_json(
            200,
            {
                "status": "ok",
                "service": "care-sense-worker",
                "api_binding_configured": bool(os.environ.get("API_URL")),
            },
        )

    def do_POST(self) -> None:
        api_base = os.environ.get("API_URL", "http://localhost:8000")
        target = urljoin(api_base.rstrip("/") + "/", "api/v1/automation/run-due")
        req = urllib.request.Request(
            target,
            method="POST",
            data=b"{}",
            headers={"Content-Type": "application/json", "X-CareSense-Role": "admin"},
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                self._write_json(resp.status, {"forwarded_to": target, "result": data})
        except urllib.error.HTTPError as exc:
            self._write_json(exc.code, {"forwarded_to": target, "error": exc.reason})
        except Exception as exc:
            self._write_json(502, {"forwarded_to": target, "error": str(exc)})

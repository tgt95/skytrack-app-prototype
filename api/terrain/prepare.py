"""Vercel HTTP adapter for the GEDTM30 terrain service."""

import json
import os
import sys
import ctypes
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts" / "terrain"))
from server import MAX_BODY_BYTES, TerrainError, prepare_terrain, validate_request

os.environ.setdefault("GEDTM30_CACHE_DIR", "/tmp/skytrack-gedtm30")
_EXPAT_HANDLE: Any = None


class handler(BaseHTTPRequestHandler):
    @staticmethod
    def _load_native_dependencies() -> None:
        global _EXPAT_HANDLE
        if sys.platform == "linux" and _EXPAT_HANDLE is None:
            expat = Path(__file__).resolve().parents[2] / "scripts" / "terrain" / "vendor" / "libexpat.so.1"
            if expat.is_file():
                _EXPAT_HANDLE = ctypes.CDLL(str(expat), mode=ctypes.RTLD_GLOBAL)

    def _cors_headers(self) -> None:
        allowed = {
            origin.strip()
            for origin in os.environ.get("GEDTM30_ALLOWED_ORIGINS", "").split(",")
            if origin.strip()
        }
        origin = self.headers.get("Origin")
        if "*" in allowed:
            self.send_header("Access-Control-Allow-Origin", "*")
        elif origin in allowed:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "600")

    def _json(self, status: int, body: dict[str, Any]) -> None:
        encoded = json.dumps(body, separators=(",", ":"), allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        if status == 405:
            self.send_header("Allow", "POST, OPTIONS")
        self._cors_headers()
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(encoded)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors_headers()
        self.end_headers()

    def do_POST(self) -> None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BODY_BYTES:
                raise TerrainError("request body size is invalid")
            body = self.rfile.read(length)
            if len(body) != length:
                raise TerrainError("request body size does not match Content-Length")
            payload = json.loads(body)
            lat, lon, radius = validate_request(payload)
            self._load_native_dependencies()
            terrain = prepare_terrain(lat, lon, radius)
        except ValueError as exc:
            # TerrainError, UnicodeDecodeError and JSONDecodeError subclass ValueError.
            self._json(400, {"error": str(exc)})
        except Exception:
            self._json(500, {"error": "terrain preparation failed"})
        else:
            self._json(200, terrain)

    def do_GET(self) -> None:
        self._json(405, {"error": "method not allowed"})

    do_PUT = do_DELETE = do_PATCH = do_HEAD = do_GET

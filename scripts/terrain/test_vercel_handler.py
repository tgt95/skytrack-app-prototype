import json
import os
import tempfile
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from threading import Thread
from unittest.mock import patch

HANDLER_PATH = Path(__file__).resolve().parents[2] / "api" / "terrain" / "prepare.py"
spec = spec_from_file_location("vercel_terrain_prepare", HANDLER_PATH)
handler_module = module_from_spec(spec)
spec.loader.exec_module(handler_module)
handler_module.handler._load_native_dependencies()

from test_server import LAT, LON, make_fixture, server


ORIGIN = "https://mission-studio.github.io"
PAYLOAD = json.dumps({"lat": LAT, "lng": LON, "radiusMeters": 500})


class VercelHandlerTests(unittest.TestCase):
    def setUp(self) -> None:
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        fixture = root / "fixture.tif"
        make_fixture(fixture)
        self.cache = root / "cache"
        env = patch.dict(os.environ, {
            "GEDTM30_SOURCE_PATH": str(fixture),
            "GEDTM30_CACHE_DIR": str(self.cache),
            "GEDTM30_ALLOWED_ORIGINS": f" {ORIGIN}, https://preview.example ",
        })
        env.start()
        self.addCleanup(env.stop)

        spec = spec_from_file_location("vercel_terrain_prepare", HANDLER_PATH)
        self.adapter = module_from_spec(spec)
        spec.loader.exec_module(self.adapter)
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), self.adapter.handler)
        self.addCleanup(self.httpd.server_close)
        thread = Thread(target=self.httpd.serve_forever, kwargs={"poll_interval": 0.01})
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.httpd.shutdown)

    def request(self, method, body=None, headers=None):
        connection = HTTPConnection(*self.httpd.server_address, timeout=5)
        try:
            connection.request(method, "/api/terrain/prepare", body, headers or {})
            response = connection.getresponse()
            return response.status, response.headers, response.read()
        finally:
            connection.close()

    def test_post_prepares_and_caches_terrain(self) -> None:
        status, headers, body = self.request(
            "POST", PAYLOAD, {"Content-Type": "application/json", "Origin": ORIGIN}
        )
        self.assertEqual(status, 200)
        self.assertEqual(headers.get_content_type(), "application/json")
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(headers["Access-Control-Allow-Origin"], ORIGIN)
        layer = json.loads(body)
        key = server.cache_key(LAT, LON, 500)
        self.assertEqual(layer["sourceName"], "GEDTM30 v20250611")
        self.assertEqual(layer["sourceFileName"], f"gedtm30-{key}.tif")
        self.assertEqual(json.loads((self.cache / f"{key}.json").read_text()), layer)

    def test_post_rejects_invalid_body(self) -> None:
        for body, request_headers in (
            ("{", {}),
            ("{}", {}),
            (None, {"Content-Length": "invalid"}),
            (None, {"Content-Length": str(server.MAX_BODY_BYTES + 1)}),
        ):
            with self.subTest(body=body, request_headers=request_headers):
                status, headers, response = self.request("POST", body, request_headers)
                self.assertEqual(status, 400)
                self.assertEqual(headers.get_content_type(), "application/json")
                self.assertTrue(json.loads(response)["error"])

    def test_post_hides_unexpected_errors(self) -> None:
        with patch.object(self.adapter, "prepare_terrain", side_effect=RuntimeError("private")):
            status, _, body = self.request("POST", PAYLOAD)
        self.assertEqual(status, 500)
        self.assertEqual(json.loads(body), {"error": "terrain preparation failed"})

    def test_options_echoes_allowed_origin(self) -> None:
        status, headers, body = self.request("OPTIONS", headers={"Origin": ORIGIN})
        self.assertEqual(status, 204)
        self.assertEqual(body, b"")
        self.assertEqual(headers["Access-Control-Allow-Origin"], ORIGIN)
        self.assertEqual(headers["Vary"], "Origin")
        self.assertEqual(headers["Access-Control-Allow-Methods"], "POST, OPTIONS")
        self.assertEqual(headers["Access-Control-Allow-Headers"], "Content-Type")
        self.assertEqual(headers["Access-Control-Max-Age"], "600")

    def test_options_omits_disallowed_origin(self) -> None:
        status, headers, body = self.request("OPTIONS", headers={"Origin": f"{ORIGIN}.example"})
        self.assertEqual(status, 204)
        self.assertEqual(body, b"")
        self.assertNotIn("Access-Control-Allow-Origin", headers)

    def test_options_supports_same_origin_default_and_wildcard(self) -> None:
        for allowlist, expected in (("", None), ("https://preview.example, *", "*")):
            with self.subTest(allowlist=allowlist), patch.dict(
                os.environ, {"GEDTM30_ALLOWED_ORIGINS": allowlist}
            ):
                status, headers, _ = self.request("OPTIONS", headers={"Origin": ORIGIN})
                self.assertEqual(status, 204)
                self.assertEqual(headers["Access-Control-Allow-Origin"], expected)

    def test_unsupported_methods_return_405(self) -> None:
        for method in ("GET", "PUT", "DELETE", "PATCH", "HEAD"):
            with self.subTest(method=method):
                status, headers, body = self.request(method)
                self.assertEqual(status, 405)
                self.assertEqual(headers["Allow"], "POST, OPTIONS")
                if method == "HEAD":
                    self.assertEqual(body, b"")
                else:
                    self.assertEqual(json.loads(body), {"error": "method not allowed"})


if __name__ == "__main__":
    unittest.main()

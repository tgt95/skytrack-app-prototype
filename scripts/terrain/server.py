"""Local GEDTM30 terrain preparation service for Mission Studio."""

from __future__ import annotations

import hashlib
import json
import math
import os
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

SOURCE_URL = (
    "/vsicurl/https://s3.opengeohub.org/global/edtm/"
    "gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v20250611.tif"
)
SOURCE_NAME = "GEDTM30 v20250611"
CACHE_VERSION = "v20250611-r2-relative-elevations"
MAX_BODY_BYTES = 16_384
MAX_GRID_SIZE = 512
MIN_RADIUS_M = 500
MAX_RADIUS_M = 5_000


class TerrainError(ValueError):
    """A request or source raster cannot produce a valid terrain layer."""


def _number(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TerrainError(f"{label} must be a number")
    result = float(value)
    if not math.isfinite(result):
        raise TerrainError(f"{label} must be finite")
    return result


def validate_request(payload: Any) -> tuple[float, float, float]:
    if not isinstance(payload, dict):
        raise TerrainError("request body must be a JSON object")
    if set(payload) - {"lat", "lng", "radiusMeters"}:
        raise TerrainError("request contains unsupported fields")
    lat = _number(payload.get("lat"), "lat")
    lon = _number(payload.get("lng"), "lng")
    radius = _number(payload.get("radiusMeters"), "radiusMeters")
    if not -80 <= lat <= 84:
        raise TerrainError("lat must be between -80 and 84 degrees")
    if not -180 <= lon <= 180:
        raise TerrainError("lng must be between -180 and 180 degrees")
    if not MIN_RADIUS_M <= radius <= MAX_RADIUS_M:
        raise TerrainError(f"radiusMeters must be between {MIN_RADIUS_M} and {MAX_RADIUS_M}")
    return lat, lon, radius


def cache_directory() -> Path:
    configured = os.environ.get("GEDTM30_CACHE_DIR")
    if configured:
        return Path(configured).expanduser()
    base = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache"))
    return base / "skytrack" / "gedtm30"


def cache_key(lat: float, lon: float, radius: float) -> str:
    area = f"{CACHE_VERSION}:{float(lat).hex()}:{float(lon).hex()}:{float(radius).hex()}"
    return hashlib.sha256(area.encode("ascii")).hexdigest()[:24]


def _source_path() -> str:
    """Allow test/deployment operators to point at a local trusted raster.

    Request data is never used as a source path or URL.
    """
    path = os.environ.get("GEDTM30_SOURCE_PATH")
    if not path:
        return SOURCE_URL
    candidate = Path(path).expanduser().resolve()
    if not candidate.is_file():
        raise TerrainError("configured local terrain source does not exist")
    return str(candidate)


def prepare_terrain(lat: float, lon: float, radius: float) -> dict[str, Any]:
    """Read a bounded source window, reproject it to a capped square grid."""
    lat, lon, radius = float(lat), float(lon), float(radius)
    key = cache_key(lat, lon, radius)
    cache_path = cache_directory() / f"{key}.json"
    if cache_path.is_file():
        try:
            cached = json.loads(cache_path.read_text(encoding="utf-8"))
            if cached.get("sourceFileName") == f"gedtm30-{key}.tif":
                return cached
        except (OSError, ValueError, AttributeError):
            pass

    try:
        import numpy as np
        import rasterio
        from rasterio.enums import Resampling
        from rasterio.warp import reproject, transform_bounds
        from rasterio.windows import from_bounds
    except ImportError as exc:
        raise TerrainError("Rasterio and NumPy are required; check the service Python environment") from exc

    try:
        with rasterio.Env(
            GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
            GDAL_HTTP_TIMEOUT="15",
            GDAL_HTTP_MAX_RETRY="1",
        ):
            with rasterio.open(_source_path()) as source:
                if source.count < 1 or source.crs is None:
                    raise TerrainError("terrain source has no readable band or coordinate reference")
                if source.width < 2 or source.height < 2:
                    raise TerrainError("terrain source dimensions are invalid")
                if not source.crs.is_geographic or "4326" not in source.crs.to_wkt():
                    raise TerrainError("terrain source horizontal CRS must be WGS84")

                metadata_scale = float(source.scales[0] if source.scales else 1.0)
                metadata_offset = float(source.offsets[0] if source.offsets else 0.0)
                # GEDTM30 v20250611 stores decimetres; generated local samples
                # may carry either an explicit 0.1 scale tag or the default 1.
                if metadata_scale not in (0.1, 1.0) or metadata_offset != 0.0:
                    raise TerrainError("terrain source has invalid elevation units")
                scale = 0.1
                offset = 0.0

                zone = max(1, min(60, int((lon + 180) // 6) + 1))
                target_crs = f"EPSG:{32600 + zone if lat >= 0 else 32700 + zone}"
                xform, ys = rasterio.warp.transform("EPSG:4326", target_crs, [lon], [lat])
                center_x, center_y = xform[0], ys[0]
                diameter = radius * 2
                target_bounds = (
                    center_x - radius,
                    center_y - radius,
                    center_x + radius,
                    center_y + radius,
                )
                source_bounds = transform_bounds(target_crs, source.crs, *target_bounds, densify_pts=21)
                requested = from_bounds(*source_bounds, transform=source.transform)
                window = requested.round_offsets().round_lengths()
                col0 = max(0, int(window.col_off) - 2)
                row0 = max(0, int(window.row_off) - 2)
                col1 = min(source.width, int(window.col_off + window.width) + 2)
                row1 = min(source.height, int(window.row_off + window.height) + 2)
                if col1 <= col0 or row1 <= row0:
                    raise TerrainError("requested area is outside GEDTM30 coverage")
                bounded = rasterio.windows.Window(col0, row0, col1 - col0, row1 - row0)
                data = source.read(1, window=bounded, masked=True)
                if data.size == 0 or data.mask.all():
                    raise TerrainError("requested area has no elevation coverage")
                src_values = np.ma.asarray(data, dtype="float32").filled(np.nan)

                # Preserve resolution where possible, with a hard response cap.
                bounds_wgs84 = transform_bounds(target_crs, "EPSG:4326", *target_bounds, densify_pts=21)
                pixel_m = max(1.0, abs(source.transform.a) * 111_320 * math.cos(math.radians(lat)))
                grid_size = max(2, min(MAX_GRID_SIZE, int(math.ceil(diameter / pixel_m))))
                dst = np.full((grid_size, grid_size), np.nan, dtype="float32")
                window_transform = rasterio.windows.transform(bounded, source.transform)
                west, south, east, north = bounds_wgs84
                dx = (east - west) / (grid_size - 1)
                dy = (north - south) / (grid_size - 1)
                reproject(
                    source=src_values,
                    destination=dst,
                    src_transform=window_transform,
                    src_crs=source.crs,
                    src_nodata=np.nan,
                    # Treat response samples as nodes at bbox edges, matching
                    # Mission Studio's terrain interpolation convention.
                    dst_transform=rasterio.transform.from_origin(west - dx / 2, north + dy / 2, dx, dy),
                    dst_crs="EPSG:4326",
                    dst_nodata=np.nan,
                    resampling=Resampling.bilinear,
                    init_dest_nodata=True,
                )
                valid = np.isfinite(dst)
                if not valid.all():
                    missing = int(dst.size - valid.sum())
                    raise TerrainError(f"requested area includes {missing} NoData terrain cells")
                elevations = (dst * scale + offset).astype("float64")
                if not np.isfinite(elevations).all() or float(elevations.min()) < -500 or float(elevations.max()) > 10_000:
                    raise TerrainError("terrain source contains elevations outside the accepted range")
                base_elevation = float(elevations.mean())
                bbox = [float(v) for v in bounds_wgs84]
                vertical_reference = "EPSG:3855 (EGM2008)"
    except TerrainError:
        raise
    except Exception as exc:  # Convert GDAL/source failures into stable API errors.
        raise TerrainError(f"could not read terrain source: {exc}") from exc

    layer = {
        "sourceFileName": f"gedtm30-{key}.tif",
        "center": {"lat": lat, "lon": lon},
        "bbox": bbox,
        "widthM": diameter,
        "gridSize": grid_size,
        # The Cesium provider adds baseElevationM to every grid sample.
        "elevationsM": (elevations - base_elevation).ravel(order="C").tolist(),
        "baseElevationM": base_elevation,
        "sourceResolutionM": pixel_m,
        "sourceName": SOURCE_NAME,
        "horizontalReference": "EPSG:4326",
        "verticalReference": vertical_reference,
    }
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=cache_path.parent, delete=False) as tmp:
        json.dump(layer, tmp, separators=(",", ":"), allow_nan=False)
        temp_path = Path(tmp.name)
    temp_path.replace(cache_path)
    return layer


class Handler(BaseHTTPRequestHandler):
    server_version = "SkyTrackTerrain/1.0"

    def _json(self, status: int, body: dict[str, Any]) -> None:
        encoded = json.dumps(body, separators=(",", ":"), allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def do_POST(self) -> None:  # noqa: N802 - stdlib handler API
        if self.path != "/api/terrain/prepare":
            self._json(404, {"error": "route not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY_BYTES:
                raise TerrainError("request body size is invalid")
            payload = json.loads(self.rfile.read(length))
            lat, lon, radius = validate_request(payload)
            self._json(200, prepare_terrain(lat, lon, radius))
        except (TerrainError, ValueError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            self._json(400, {"error": str(exc)})
        except Exception:
            self._json(500, {"error": "terrain preparation failed"})

    def log_message(self, format: str, *args: Any) -> None:
        print(f"{self.address_string()} - {format % args}")


def main() -> None:
    host = os.environ.get("GEDTM30_HOST", "127.0.0.1")
    port = int(os.environ.get("GEDTM30_PORT", "8794"))
    server = ThreadingHTTPServer((host, port), Handler)
    print(f"GEDTM30 terrain service listening at http://{host}:{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()

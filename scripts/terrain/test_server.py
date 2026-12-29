import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import rasterio
from rasterio.transform import from_origin

import server


LAT = 11.3044
LON = 108.725


def make_fixture(path: Path, *, nodata_strip: bool = False) -> None:
    resolution = 0.00025
    width = height = 1000
    west = LON - width * resolution / 2
    north = LAT + height * resolution / 2
    rows = np.arange(height, dtype="int32")[:, None]
    cols = np.arange(width, dtype="int32")[None, :]
    data = np.broadcast_to(100 + rows * 10 + cols, (height, width)).copy()
    if nodata_strip:
        data[:, width // 2 - 2:width // 2 + 3] = -2147483648
    profile = {
        "driver": "GTiff", "dtype": "int32", "count": 1,
        "width": width, "height": height, "crs": "EPSG:4326",
        "transform": from_origin(west, north, resolution, resolution),
        "nodata": -2147483648,
    }
    with rasterio.open(path, "w", **profile) as dst:
        dst.write(data, 1)
        dst.scales = (0.1,)
        dst.offsets = (0.0,)


class TerrainServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.fixture = self.root / "fixture.tif"
        make_fixture(self.fixture)
        self.env = patch.dict(os.environ, {
            "GEDTM30_SOURCE_PATH": str(self.fixture),
            "GEDTM30_CACHE_DIR": str(self.root / "cache"),
        })
        self.env.start()

    def tearDown(self) -> None:
        self.env.stop()
        self.temp.cleanup()

    def test_response_is_bounded_scaled_north_first_and_cached(self) -> None:
        layer = server.prepare_terrain(LAT, LON, 500)
        self.assertEqual(layer["sourceName"], "GEDTM30 v20250611")
        self.assertEqual(layer["sourceFileName"], "gedtm30-" + server.cache_key(LAT, LON, 500) + ".tif")
        self.assertEqual(layer["widthM"], 1000)
        self.assertEqual(len(layer["bbox"]), 4)
        west, south, east, north = layer["bbox"]
        self.assertLess(west, LON)
        self.assertLess(south, LAT)
        self.assertGreater(east, LON)
        self.assertGreater(north, LAT)
        self.assertLessEqual(layer["gridSize"], 512)
        self.assertEqual(len(layer["elevationsM"]), layer["gridSize"] ** 2)
        self.assertTrue(all(np.isfinite(layer["elevationsM"])))
        self.assertLess(layer["elevationsM"][0], layer["elevationsM"][-1])
        self.assertGreater(layer["elevationsM"][0] + layer["baseElevationM"], 0)
        self.assertGreater(layer["elevationsM"][-1] + layer["baseElevationM"], layer["elevationsM"][0] + layer["baseElevationM"])
        self.assertAlmostEqual(sum(layer["elevationsM"]) / len(layer["elevationsM"]), 0, places=7)
        center_index = (layer["gridSize"] // 2) * layer["gridSize"] + layer["gridSize"] // 2
        self.assertAlmostEqual(
            layer["elevationsM"][center_index] + layer["baseElevationM"],
            559.45,
            delta=0.5,
        )
        cache_files = list((self.root / "cache").glob("*.json"))
        self.assertEqual(len(cache_files), 1)
        self.assertEqual(json.loads(cache_files[0].read_text()), layer)
        self.assertEqual(server.prepare_terrain(LAT, LON, 500), layer)
        self.assertEqual(len(list((self.root / "cache").glob("*.json"))), 1)
        self.assertNotEqual(server.cache_key(LAT, LON, 500), server.cache_key(LAT, LON, 500.01))

    def test_invalid_request_inputs_are_rejected(self) -> None:
        for payload in (
            {}, {"lat": True, "lng": LON, "radiusMeters": 500},
            {"lat": 90, "lng": LON, "radiusMeters": 500},
            {"lat": LAT, "lng": LON, "radiusMeters": 200},
            {"lat": LAT, "lng": LON, "radiusMeters": float("nan")},
            {"lat": LAT, "lng": LON, "radiusMeters": 500, "url": "https://example.com/other.tif"},
        ):
            with self.subTest(payload=payload), self.assertRaises(server.TerrainError):
                server.validate_request(payload)

    def test_nodata_inside_requested_area_is_an_error(self) -> None:
        make_fixture(self.fixture, nodata_strip=True)
        with self.assertRaisesRegex(server.TerrainError, "NoData"):
            server.prepare_terrain(LAT, LON, 500)

    def test_source_timeout_is_returned_as_a_stable_terrain_error(self) -> None:
        with patch("rasterio.open", side_effect=TimeoutError("source timed out")):
            with self.assertRaisesRegex(server.TerrainError, "source timed out"):
                server.prepare_terrain(LAT, LON, 500)


if __name__ == "__main__":
    unittest.main()

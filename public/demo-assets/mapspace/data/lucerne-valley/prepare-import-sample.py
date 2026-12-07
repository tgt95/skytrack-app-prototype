"""Rebuild the GEDTM30 elevation window for the Highway 18 / Lucerne Valley sample.

The source is a single global Cloud Optimized GeoTIFF. This script reads only the
needed 360 x 360 pixel window over HTTP range requests, so no full download is
required. Output keeps the native int32 decimeter values plus the 0.1 scale tag,
matching the Santorini import sample.

Requires rasterio (GDAL). Usage:
    python prepare-import-sample.py
"""

from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.windows import Window

SOURCE = (
    "https://s3.opengeohub.org/global/edtm/"
    "gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v20250611.tif"
)
OUTPUT = Path(__file__).with_name("gedtm30-highway-18-window.tif")

# Town centre of Lucerne Valley, San Bernardino County, California, on SR-18.
CENTER_LAT = 34.4439
CENTER_LON = -116.9678
SIZE_PX = 360  # 360 x 0.00025 deg = 0.09 deg, about 10 km
NODATA = -2147483648
SCALE = 0.1  # source stores decimeters


def main() -> None:
    src = rasterio.open(f"/vsicurl/{SOURCE}")
    res = src.res[0]

    half = SIZE_PX * res / 2
    left = round((CENTER_LON - half) / res) * res
    top = round((CENTER_LAT + half) / res) * res

    window = Window(
        col_off=round((left - src.bounds.left) / res),
        row_off=round((src.bounds.top - top) / res),
        width=SIZE_PX,
        height=SIZE_PX,
    )
    data = src.read(1, window=window, boundless=True, fill_value=NODATA)

    profile = {
        "driver": "GTiff",
        "dtype": "int32",
        "count": 1,
        "width": SIZE_PX,
        "height": SIZE_PX,
        "crs": src.crs,
        "transform": from_origin(left, top, res, res),
        "nodata": NODATA,
        "compress": "deflate",
        "tiled": True,
        "blockxsize": 2048,
        "blockysize": 2048,
    }
    with rasterio.open(OUTPUT, "w", **profile) as dst:
        dst.write(data, 1)
        dst.scales = (SCALE,)
        dst.offsets = (0.0,)
        dst.descriptions = ("GEDTM30 terrain height (decimetre)",)

    valid = data[data != NODATA] * SCALE
    print(f"wrote {OUTPUT.name} {SIZE_PX}x{SIZE_PX}")
    print(f"bounds {left:.5f},{top - SIZE_PX * res:.5f},{left + SIZE_PX * res:.5f},{top:.5f}")
    print(
        "elevation m: "
        f"min {valid.min():.1f} max {valid.max():.1f} mean {valid.mean():.1f} "
        f"n {valid.size} nodata {data.size - valid.size}"
    )


if __name__ == "__main__":
    main()

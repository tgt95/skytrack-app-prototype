"""Rebuild the GEDTM30 elevation windows for the Vĩnh Hảo toll station sample.

The source is a single global Cloud Optimized GeoTIFF. This script reads only the
needed windows over HTTP range requests, so no full download is required.

Three outputs are written:
  - decimetre int32 with a 0.1 scale tag (the format used by the other samples),
    14 km and 10 km wide;
  - the same 14 km window as float32 metres with a 1.0 scale and -9999 NoData.

Requires rasterio (GDAL). Usage:
    python prepare-import-sample.py
"""

from pathlib import Path

import rasterio
from rasterio.transform import from_origin
from rasterio.windows import Window

SOURCE = (
    "https://s3.opengeohub.org/global/edtm/"
    "gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v20250611.tif"
)
HERE = Path(__file__).parent

# Toll booth node "Trạm Thu phí Vĩnh Hảo" on the Cam Lâm - Vĩnh Hảo expressway.
CENTER_LAT = 11.3044
CENTER_LON = 108.725
SOURCE_NODATA = -2147483648
SOURCE_SCALE = 0.1

VARIANTS = (
    ("gedtm30-vinh-hao-window.tif", 512, "decimetre"),
    ("gedtm30-vinh-hao-window-10km.tif", 360, "decimetre"),
    ("gedtm30-vinh-hao-window-meters.tif", 512, "metre"),
)


def read_window(src, size_px: int):
    res = src.res[0]
    half = size_px * res / 2
    left = round((CENTER_LON - half) / res) * res
    top = round((CENTER_LAT + half) / res) * res
    window = Window(
        col_off=round((left - src.bounds.left) / res),
        row_off=round((src.bounds.top - top) / res),
        width=size_px,
        height=size_px,
    )
    data = src.read(1, window=window, boundless=True, fill_value=SOURCE_NODATA)
    return data, left, top


def write_decimetre(path: Path, data, left: float, top: float, res: float, size_px: int) -> None:
    profile = {
        "driver": "GTiff",
        "dtype": "int32",
        "count": 1,
        "width": size_px,
        "height": size_px,
        "crs": "EPSG:4326",
        "transform": from_origin(left, top, res, res),
        "nodata": SOURCE_NODATA,
        "compress": "deflate",
        "tiled": True,
        "blockxsize": 2048,
        "blockysize": 2048,
    }
    with rasterio.open(path, "w", **profile) as dst:
        dst.write(data, 1)
        dst.scales = (SOURCE_SCALE,)
        dst.offsets = (0.0,)
        dst.descriptions = ("GEDTM30 terrain height (decimetre)",)


def write_metre(path: Path, data, left: float, top: float, res: float, size_px: int) -> None:
    nodata = -9999.0
    metres = data.astype("float32") * SOURCE_SCALE
    metres[data == SOURCE_NODATA] = nodata
    profile = {
        "driver": "GTiff",
        "dtype": "float32",
        "count": 1,
        "width": size_px,
        "height": size_px,
        "crs": "EPSG:4326",
        "transform": from_origin(left, top, res, res),
        "nodata": nodata,
        "compress": "deflate",
        "tiled": True,
        "blockxsize": 2048,
        "blockysize": 2048,
    }
    with rasterio.open(path, "w", **profile) as dst:
        dst.write(metres, 1)
        dst.scales = (1.0,)
        dst.offsets = (0.0,)
        dst.descriptions = ("GEDTM30 terrain height (metre)",)


def main() -> None:
    src = rasterio.open(f"/vsicurl/{SOURCE}")
    res = src.res[0]

    for name, size_px, mode in VARIANTS:
        data, left, top = read_window(src, size_px)
        path = HERE / name
        if mode == "metre":
            write_metre(path, data, left, top, res, size_px)
            values = data[data != SOURCE_NODATA] * SOURCE_SCALE
        else:
            write_decimetre(path, data, left, top, res, size_px)
            values = data[data != SOURCE_NODATA] * SOURCE_SCALE

        print(f"{name}: {size_px}x{size_px} {mode}")
        print(f"  bounds {left:.5f},{top - size_px * res:.5f},{left + size_px * res:.5f},{top:.5f}")
        print(
            "  elevation m: "
            f"min {values.min():.1f} max {values.max():.1f} mean {values.mean():.1f} "
            f"n {values.size} nodata {data.size - values.size}"
        )


if __name__ == "__main__":
    main()
